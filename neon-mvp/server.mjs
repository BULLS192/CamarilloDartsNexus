import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pg from 'pg';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {validateWorkspace,validateTransition} from './validation.mjs';

const {DATABASE_URL,NEON_AUTH_BASE_URL,NEON_AUTH_JWKS_URL}=process.env;
if(!DATABASE_URL||!NEON_AUTH_BASE_URL||!NEON_AUTH_JWKS_URL)throw Error('Missing server environment configuration');
const issuer=new URL(NEON_AUTH_BASE_URL).origin;
const jwks=createRemoteJWKSet(new URL(NEON_AUTH_JWKS_URL));
const pool=new pg.Pool({connectionString:DATABASE_URL,max:5,connectionTimeoutMillis:12000,statement_timeout:10000});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/app.css':['app.css','text/css; charset=utf-8']};
function send(res,status,value){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(value))}
function error(status,message){return Object.assign(Error(message),{status})}
async function body(req){let n=0,a=[];for await(const c of req){n+=c.length;if(n>8*1024*1024)throw error(413,'Workspace exceeds MVP size limit');a.push(c)}try{return JSON.parse(Buffer.concat(a).toString('utf8'))}catch{throw error(400,'Invalid JSON')}}
async function identity(req){
  const h=req.headers.authorization||'';
  if(!h.startsWith('Bearer '))throw error(401,'Sign in to NEXUS');
  let sub;
  try{const {payload}=await jwtVerify(h.slice(7),jwks,{issuer,algorithms:['EdDSA'],requiredClaims:['sub','exp']});sub=payload.sub;if(!uuid.test(sub))throw Error('subject')}catch{throw error(401,'Invalid or expired session')}
  // Trust the verified email in the managed Auth database, not user-supplied claims.
  const {rows:[claim]}=await pool.query(
    'UPDATE nexus_mvp.identity_claims c SET neon_subject=$1, linked_at=coalesce(c.linked_at,now()) FROM neon_auth."user" u, nexus_import.nexus_people p WHERE u.id=$1 AND u."emailVerified"=true AND coalesce(u.banned,false)=false AND c.email_hash=encode(sha256(convert_to(lower(trim(u.email)),\'UTF8\')),\'hex\') AND (c.neon_subject IS NULL OR c.neon_subject=$1) AND p.id=c.person_id AND p.status=\'active\' AND p.is_test=false RETURNING c.person_id',
    [sub]);
  if(!claim)throw error(403,'Verified account is not linked to an eligible NEXUS identity');
  const {rows:[person]}=await pool.query('SELECT id,nexus_id,display_name FROM nexus_import.nexus_people WHERE id=$1',[claim.person_id]);
  const {rows:orgs}=await pool.query("SELECT DISTINCT o.id,o.name FROM nexus_import.nexus_organizations o JOIN nexus_import.nexus_organization_memberships m ON m.organization_id=o.id JOIN nexus_import.nexus_membership_roles r ON r.membership_id=m.id WHERE m.person_id=$1 AND m.status='active' AND o.status='active' AND r.role_code='owner' ORDER BY o.name",[person.id]);
  if(!orgs.length)throw error(403,'NEXUS MVP currently requires an existing organization Owner assignment');
  return {person,orgs};
}
const publicOrigin='https://nexus.omnidite.com';
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin===publicOrigin){
    res.setHeader('Access-Control-Allow-Origin',publicOrigin);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Methods','GET, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age','600');
  }
  if(req.method==='OPTIONS'){
    res.writeHead(origin===publicOrigin?204:403);return res.end();
  }
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+issuer+"; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&path==='/health'){
      await pool.query('SELECT 1 FROM nexus_mvp.workspaces LIMIT 1');
      return send(res,200,{ok:true,database:'neon',mode:'production',version:'0.4.0'});
    }
    if(req.method==='GET'&&path==='/api/config')return send(res,200,{authUrl:NEON_AUTH_BASE_URL});
    if(req.method==='GET'&&Object.hasOwn(files,path)){
      const [name,type]=files[path];const bytes=await readFile(new URL('./public/'+name,import.meta.url));
      res.writeHead(200,{'content-type':type,'cache-control':'no-store'});return res.end(bytes);
    }
    if(!path.startsWith('/api/'))return send(res,404,{error:'Not found'});
    const user=await identity(req);
    if(req.method==='GET'&&path==='/api/me')return send(res,200,user);
    const catalogMatch=path.match(/^\/api\/catalog\/([0-9a-f-]+)$/i);
    if(req.method==='GET'&&catalogMatch){
      const org=user.orgs.find(o=>o.id===catalogMatch[1]);
      if(!org)throw error(403,'No access to this organization');
      const [players,venues,competitions,templates]=await Promise.all([
        pool.query("SELECT DISTINCT p.nexus_id,p.display_name FROM nexus_import.nexus_people p JOIN nexus_import.nexus_organization_memberships m ON m.person_id=p.id WHERE m.organization_id=$1 AND m.status='active' AND p.status='active' AND p.is_test=false ORDER BY p.display_name,p.nexus_id",[org.id]),
        pool.query("SELECT DISTINCT v.id,v.name,v.city,v.state,v.address_line1,v.address_line2,v.postal_code,v.country_code,v.website_url FROM nexus_import.nexus_venues v JOIN nexus_import.nexus_organization_venues ov ON ov.venue_id=v.id WHERE ov.organization_id=$1 AND v.status='active' ORDER BY v.name",[org.id]),
        pool.query("SELECT id,name,competition_type,competition_mode,dart_type,status FROM nexus_import.nexus_competitions WHERE organization_id=$1 ORDER BY name",[org.id]),
        pool.query("SELECT id,name,competition_type,competition_mode,dart_type FROM nexus_import.nexus_competition_templates WHERE organization_id=$1 AND active=true ORDER BY name",[org.id])
      ]);
      return send(res,200,{players:players.rows,venues:venues.rows,competitions:competitions.rows,templates:templates.rows});
    }
    const match=path.match(/^\/api\/workspace\/([0-9a-f-]+)$/i);
    if(!match||!uuid.test(match[1]))return send(res,404,{error:'Not found'});
    const org=user.orgs.find(o=>o.id===match[1]);
    if(!org)throw error(403,'No access to this organization');
    if(req.method==='GET'){
      const {rows:[w]}=await pool.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1',[org.id]);
      return send(res,200,{revision:Number(w?.revision??0),state:w?.state??null});
    }
    if(req.method!=='PUT')return send(res,405,{error:'Method not allowed'});
    if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
    const data=await body(req);
    if(!Number.isSafeInteger(data.revision)||data.revision<0)throw error(400,'Invalid revision');
    if(!validateWorkspace(data.state,org.name))throw error(400,'Invalid or cross-organization workspace');
    const state=JSON.stringify(data.state);
    const db=await pool.connect();
    try{
      await db.query('BEGIN');
      const {rows:[prior]}=await db.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1 FOR UPDATE',[org.id]);
      if(Number(prior?.revision??0)!==data.revision)throw error(409,'Workspace has changed. Export unsaved work and reload; no changes were overwritten.');
      if(!validateTransition(prior?.state,data.state))throw error(422,'Competition rules, entrants and confirmed results are locked. Corrections require an audited workflow.');
      const result=data.revision===0?
        await db.query('INSERT INTO nexus_mvp.workspaces(organization_id,revision,state,updated_by) VALUES($1,1,$2::jsonb,$3) ON CONFLICT(organization_id) DO NOTHING RETURNING revision::text',[org.id,state,user.person.id]):
        await db.query('UPDATE nexus_mvp.workspaces SET revision=revision+1,state=$2::jsonb,updated_by=$3,updated_at=now() WHERE organization_id=$1 AND revision=$4 RETURNING revision::text',[org.id,state,user.person.id,data.revision]);
      if(!result.rowCount)throw error(409,'Workspace has changed. Export unsaved work and reload; no changes were overwritten.');
      const revision=Number(result.rows[0].revision);
      await db.query('INSERT INTO nexus_mvp.workspace_audit(organization_id,revision,actor_id,state_sha256) VALUES($1,$2,$3,$4)',[org.id,revision,user.person.id,createHash('sha256').update(state).digest('hex')]);
      await db.query('COMMIT');
      return send(res,200,{revision});
    }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
  }catch(e){if(!e.status)console.error('Request failed',e.code||e.name);send(res,e.status||503,{error:e.status?e.message:'Service unavailable; retry or contact NEXUS administrator.'})}
});
server.listen(Number(process.env.PORT||8787),'0.0.0.0',()=>console.log('NEXUS production MVP started'));
