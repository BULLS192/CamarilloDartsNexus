import {handleChampionship,handlePublicChampionship} from './championship-route.mjs';
import {publicListings,validateListing} from './public-events.mjs';
import {makeBackup,inspectBackup} from './backup.mjs';
import {effectiveRoleExpression,roleJoins,roleFilter,memberRoles,normalizeDelegation,mayDelegate,freshAccess} from './permissions.mjs';
import {validTocLinkInput,mergeTocEvidence} from './toc-links.mjs';
import {withGlobalLocations,validateGlobalChange} from './global-locations.mjs';
import {lockGlobal,bookings,changeGlobal,directoryMeta} from './global-store.mjs';
import {cleanPlayerName} from './player-directory.mjs';
import {validPlayerRef} from './director.mjs';
import {trainingCommand,trainingView,trainingRevision} from './training.mjs';
import {ownPlayerView} from './player-portal.mjs';
import {authorizedProfiles} from './profiles.mjs';
import {proxyAuth} from './auth-proxy.mjs';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {venueProposal,publicVenue,applyVenueProposal,verifyVenue,preserveVerification} from './venue-community.mjs';
import {isDeepStrictEqual as same} from 'node:util';
import {accessPolicy,canManageMode,canScore,projectWorkspace,mergeWorkspace,viewerEvent} from './access.mjs';
import {applyMatchCommand,validateSnapshotMatchChanges} from './match-commands.mjs';
import pg from 'pg';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {validateWorkspace,validateTransition} from './validation.mjs';

// The server factory accepts only in-process dependencies. Production startup never uses test credentials or storage.
export function createNexusServer({pool,authBaseUrl:NEON_AUTH_BASE_URL,jwks}){
const issuer=new URL(NEON_AUTH_BASE_URL).origin;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const files={'/city-singles':['city-singles.html','text/html; charset=utf-8'],'/city-singles.js':['city-singles.js','text/javascript; charset=utf-8'],'/city-singles.css':['city-singles.css','text/css; charset=utf-8'],'/events':['events.html','text/html; charset=utf-8'],'/events.js':['events.js','text/javascript; charset=utf-8'],'/events-filters.js':['events-filters.js','text/javascript; charset=utf-8'],'/events-schedule.js':['events-schedule.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/app.css':['app.css','text/css; charset=utf-8'],'/leaflet.css':['leaflet.css','text/css; charset=utf-8'],'/street-map.js':['street-map.js','text/javascript; charset=utf-8'],'/maplibre-worker.js':['maplibre-worker.js','text/javascript; charset=utf-8'],'/maplibre.css':['maplibre.css','text/css; charset=utf-8']};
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
  const {rows:memberships}=await pool.query("SELECT o.id,o.name,"+effectiveRoleExpression+" AS roles FROM nexus_import.nexus_organizations o JOIN nexus_import.nexus_organization_memberships m ON m.organization_id=o.id "+roleJoins+" WHERE m.person_id=$1 AND m.status='active' AND o.status='active' AND "+roleFilter+" GROUP BY o.id,o.name,m.id,ov.roles ORDER BY o.name",[person.id]);
  const orgs=memberships.map(o=>({...o,access:accessPolicy(o.roles)}));
  if(!orgs.length)throw error(403,'No active NEXUS organization membership');
  return {person,orgs};
}
async function verifyPlayerRefs(db,org,prior,next){
 const old=new Map((prior?.drafts??[]).flatMap(d=>d.registrations.map(r=>[d.id+'|'+r.id,r])));
 const fresh=(next.drafts??[]).flatMap(d=>d.registrations.flatMap(r=>{const p=old.get(d.id+'|'+r.id);return r.members.flatMap((label,i)=>{const ref=r.memberRefs?.[i]??r.playerRef??null,prev=p?.memberRefs?.[i]??p?.playerRef??null;return ref&&(ref!==prev||p?.members[i]!==label)?[{playerRef:ref,label}]:[];});}));
 if(!fresh.length)return;
 const {rows}=await db.query('SELECT ref,name FROM nexus_mvp.player_registry WHERE ref=ANY($1::text[])',[[...new Set(fresh.map(r=>r.playerRef))]]);
 const names=new Map(rows.map(p=>[p.ref,p.name]));
 if(fresh.some(r=>!names.has(r.playerRef)||names.get(r.playerRef)!==r.label))throw error(422,'Player reference must match an authorized directory entry.');
}
const publicOrigin='https://nexus.omnidite.com';
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin===publicOrigin){
    res.setHeader('Access-Control-Allow-Origin',publicOrigin);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Methods','GET, PUT, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age','600');
  }
  if(req.method==='OPTIONS'){
    res.writeHead(origin===publicOrigin?204:403);return res.end();
  }
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+issuer+" https://tiles.openfreemap.org; worker-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&path==='/health'){
      await pool.query('SELECT 1 FROM nexus_mvp.workspaces LIMIT 1');
      return send(res,200,{ok:true,database:'neon',mode:'production',version:'1.0.0-rc.23'});
    }
    if(path.startsWith('/api/auth/'))return await proxyAuth(req,res,{baseUrl:NEON_AUTH_BASE_URL,publicOrigin});
    if(req.method==='GET'&&path==='/api/config')return send(res,200,{authUrl:NEON_AUTH_BASE_URL,firstPartyAuth:true});
    if(req.method==='GET'&&Object.hasOwn(files,path)){
      const [name,type]=files[path];const bytes=await readFile(new URL('./public/'+name,import.meta.url));
      res.writeHead(200,{'content-type':type,'cache-control':'no-store'});return res.end(bytes);
    }
    if(!path.startsWith('/api/'))return send(res,404,{error:'Not found'});
    const watch=path.match(/^\/api\/watch\/([0-9a-f-]+)\/([A-Za-z0-9-]+)$/);
    if(req.method==='GET'&&watch){
      if(!uuid.test(watch[1])||watch[2].length>150)throw error(404,'Scoreboard not published');
      const {rows:[w]}=await pool.query("SELECT o.name,w.state FROM nexus_mvp.workspaces w JOIN nexus_import.nexus_organizations o ON o.id=w.organization_id WHERE w.organization_id=$1 AND o.status='active'",[watch[1]]);
      const e=w?.state?.events.find(e=>e.id===watch[2]&&e.published===true);
      if(!e)throw error(404,'Scoreboard not published');
      return send(res,200,{org:w.name,event:viewerEvent(e)});
    }
    if(req.method==='GET'&&path==='/api/public-events'){
      const {rows:[g]}=await pool.query('SELECT revision::text,locations FROM nexus_mvp.global_locations WHERE singleton=true');
      const {rows}=await pool.query("SELECT id,location_id,title,first_date::text,start_time::text,recurrence,dart_type,entry_fee::text,source_url,details,event_options FROM nexus_mvp.public_event_listings WHERE active=true ORDER BY first_date,start_time,title LIMIT 5000");
      return send(res,200,{events:publicListings(rows,g?.locations??[])});
    }
    if(path==='/api/public-championship')return await handlePublicChampionship({req,res,pool,send,error,body});
    const user=await identity(req);
    const cityMatch=path.match(/^\/api\/championship\/([0-9a-f-]+)$/i);
    if(cityMatch)return await handleChampionship({req,res,pool,user,orgId:cityMatch[1],send,error,body});
    const listingMatch=path.match(/^\/api\/event-listings\/([0-9a-f-]+)$/i);
    if(listingMatch){
      const org=user.orgs.find(o=>o.id===listingMatch[1]&&o.access.owner);
      if(!org)throw error(403,'Owner access required to manage public events');
      if(req.method!=='POST')throw error(405,'Method not allowed');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const x=await body(req),db=await pool.connect();
      try{await db.query('BEGIN');const access=await freshAccess(db,org.id,user.person.id,accessPolicy);if(!access.owner)throw error(403,'Owner access revoked');
        if(x.action==='archive'){
          if(!uuid.test(x.id??''))throw error(422,'Invalid listing ID');
          const result=await db.query('UPDATE nexus_mvp.public_event_listings SET active=false,updated_at=now() WHERE id=$1 AND active=true RETURNING id',[x.id]);if(!result.rows.length)throw error(404,'Listing not found');
        }else{
          const {rows:[g]}=await db.query('SELECT revision::text,locations FROM nexus_mvp.global_locations WHERE singleton=true');
          let v;try{v=validateListing(x,g?.locations??[])}catch(e){throw error(422,e.message)}
          const values=[v.locationId,v.title,v.date,v.time,v.recurrence,v.dartType,v.fee,v.source,v.details,JSON.stringify(v.options)];
          if(x.id){
            if(!uuid.test(x.id))throw error(422,'Invalid listing ID');
            const result=await db.query("UPDATE nexus_mvp.public_event_listings SET location_id=$1,title=$2,first_date=$3,start_time=$4,recurrence=$5,dart_type=$6,entry_fee=$7,source_url=$8,details=$9,event_options=$10::jsonb,updated_at=now() WHERE id=$11 AND active=true RETURNING id",[...values,x.id]);if(!result.rows.length)throw error(404,'Listing not found');
          }else{
            await db.query("INSERT INTO nexus_mvp.public_event_listings(location_id,title,first_date,start_time,recurrence,dart_type,entry_fee,source_url,details,event_options) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)",values);
          }
        }
        await db.query('COMMIT');return send(res,200,{ok:true});
      }catch(e){await db.query('ROLLBACK');if(e.code==='23505')throw error(409,'A listing already exists for this venue, title and first date. Edit the existing listing.');throw e}finally{db.release()}
    }
    if(req.method==='GET'&&path==='/api/me')return send(res,200,user);
    const communityMatch=path.match(/^\/api\/venue-community\/([0-9a-f-]+)$/i);
    if(communityMatch){
      const org=user.orgs.find(o=>o.id===communityMatch[1]);if(!org)throw error(403,'Organization membership required');
      if(req.method==='GET'){
        const {rows:[g]}=await pool.query('SELECT revision::text,locations FROM nexus_mvp.global_locations WHERE singleton=true');
        const {rows}=await pool.query("SELECT id,payload,status,created_at,reviewed_at,review_note FROM nexus_mvp.venue_submissions WHERE organization_id=$1 AND ($2::boolean OR submitted_by=$3) ORDER BY created_at DESC LIMIT 100",[org.id,org.access.manager,user.person.id]);
        return send(res,200,{locationRevision:Number(g.revision),locations:g.locations.filter(l=>org.access.manager||l.active).map(publicVenue),submissions:rows});
      }
      if(req.method!=='POST')throw error(405,'Method not allowed');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const c=await body(req),db=await pool.connect();
      try{await db.query('BEGIN');const g=await lockGlobal(db);const access=await freshAccess(db,org.id,user.person.id,accessPolicy);
        // Require an extant membership even for read-only players.
        const {rows:[membership]}=await db.query("SELECT m.id FROM nexus_import.nexus_organization_memberships m JOIN nexus_import.nexus_people p ON p.id=m.person_id JOIN nexus_import.nexus_organizations o ON o.id=m.organization_id WHERE m.organization_id=$1 AND m.person_id=$2 AND m.status='active' AND p.status='active' AND NOT p.is_test AND o.status='active' LIMIT 1",[org.id,user.person.id]);if(!membership)throw error(403,'Membership no longer active');
        if(c.action==='submit'){
          if(!uuid.test(c.id??''))throw error(400,'Submission ID required');
          let proposal;try{proposal=venueProposal(c.payload??{})}catch(e){throw error(422,e.message)}
          if(proposal.target&&!g.locations.some(l=>l.id===proposal.target))throw error(422,'Venue not found');
          const {rows:[count]}=await db.query("SELECT count(*)::integer AS n FROM nexus_mvp.venue_submissions WHERE organization_id=$1 AND submitted_by=$2 AND status='pending'",[org.id,user.person.id]);if(count.n>=10)throw error(429,'You have ten pending submissions. Wait for review.');
          await db.query("INSERT INTO nexus_mvp.venue_submissions(id,organization_id,submitted_by,payload) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(id) DO NOTHING",[c.id,org.id,user.person.id,JSON.stringify(proposal)]);await db.query('COMMIT');return send(res,200,{ok:true});
        }
        if(!access.manager)throw error(403,'Only managers can review or verify venues');
        if(!Number.isSafeInteger(c.locationRevision)||c.locationRevision!==g.revision)throw error(409,'Venue directory changed. Refresh before review.');
        if(c.action==='review'){
          if(!uuid.test(c.id??'')||!['approved','rejected'].includes(c.decision))throw error(400,'Invalid review');
          const {rows:[r]}=await db.query("SELECT payload,status FROM nexus_mvp.venue_submissions WHERE id=$1 AND organization_id=$2 FOR UPDATE",[c.id,org.id]);if(!r||r.status!=='pending')throw error(409,'Submission already reviewed or unavailable');
          if(c.decision==='approved'){let next;try{next=applyVenueProposal(g.locations,venueProposal(r.payload),c.id)}catch(e){throw error(422,e.message)}if(!validateGlobalChange(g.locations,next,await bookings(db),same))throw error(422,'Conflicting venue address or active board assignment');await changeGlobal(db,g,next,user.person.id,org.id);}
          await db.query("UPDATE nexus_mvp.venue_submissions SET status=$1,reviewed_by=$2,reviewed_at=now(),review_note=$3 WHERE id=$4 AND organization_id=$5",[c.decision,user.person.id,String(c.note??'').slice(0,1000),c.id,org.id]);
        }else if(c.action==='verify'){
          const evidence=typeof c.evidence==='string'?c.evidence.trim():'';if(evidence.length<5||evidence.length>1000||!['address','equipment'].includes(c.scope))throw error(422,'Verification requires evidence and a valid scope');
          const l=g.locations.find(l=>l.id===c.locationId);if(!l)throw error(404,'Venue not found');
          if(c.scope==='address'&&(!l.address1||!l.city||!l.postal))throw error(422,'Complete address before verification');
          if(c.scope==='equipment'&&!l.boards.length)throw error(422,'Enter reviewed board inventory before equipment verification');
          const next=verifyVenue(g.locations,l.id,c.scope,new Date().toISOString().slice(0,10));if(!validateGlobalChange(g.locations,next,await bookings(db),same))throw error(422,'Invalid verification');
          await db.query("INSERT INTO nexus_mvp.venue_verifications(id,location_id,organization_id,verified_by,scope,evidence) VALUES($1,$2,$3,$4,$5,$6)",[randomUUID(),l.id,org.id,user.person.id,c.scope,evidence]);await changeGlobal(db,g,next,user.person.id,org.id);
        }else throw error(400,'Unknown action');
        await db.query('COMMIT');return send(res,200,{ok:true});
      }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
    }
    const trainingMatch=path.match(/^\/api\/training\/([0-9a-f-]+)$/i);
    if(trainingMatch){
      const org=user.orgs.find(o=>o.id===trainingMatch[1]&&o.access.manager);if(!org)throw error(403,'Organization manager access required');
      const select='SELECT revision::text,simulation,last_operation,last_actor,last_request_hash FROM nexus_mvp.training_sessions WHERE organization_id=$1';
      if(req.method==='GET'){const {rows:[r]}=await pool.query(select,[org.id]);return send(res,200,{revision:Number(r?.revision??0),session:trainingView(r?.simulation)});}
      if(req.method!=='POST')throw error(405,'Method not allowed');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const c=await body(req);if(!c||!uuid.test(c.operationId??''))throw error(400,'Training operation ID required');
      const hash=createHash('sha256').update(JSON.stringify(c)).digest('hex'),db=await pool.connect();
      try{await db.query('BEGIN');await db.query("SELECT pg_advisory_xact_lock(hashtextextended('nexus-training:'||$1::text,0))",[org.id]);
       const access=await freshAccess(db,org.id,user.person.id,accessPolicy);if(!access.manager)throw error(403,'Training management access revoked');
       const {rows:[r]}=await db.query(select+' FOR UPDATE',[org.id]);const result=trainingRevision(r,c,user.person.id,hash);
       if(result.duplicate){await db.query('COMMIT');return send(res,200,{revision:result.revision,session:trainingView(r.simulation),duplicate:true});}
       let s;try{s=trainingCommand(r?.simulation,c)}catch(e){throw error(422,e.message)}
       await db.query('INSERT INTO nexus_mvp.training_sessions(organization_id,revision,simulation,last_operation,last_actor,last_request_hash) VALUES($1,$2,$3::jsonb,$4,$5,$6) ON CONFLICT(organization_id) DO UPDATE SET revision=EXCLUDED.revision,simulation=EXCLUDED.simulation,last_operation=EXCLUDED.last_operation,last_actor=EXCLUDED.last_actor,last_request_hash=EXCLUDED.last_request_hash,updated_at=now()',[org.id,result.revision,JSON.stringify(s),c.operationId,user.person.id,hash]);
       await db.query('COMMIT');return send(res,200,{revision:result.revision,session:trainingView(s)});
      }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
    }
    const ownMatch=path.match(/^\/api\/my-player\/([0-9a-f-]+)$/i);
    if(req.method==='GET'&&ownMatch){
      const org=user.orgs.find(o=>o.id===ownMatch[1]);if(!org)throw error(403,'Organization access required');
      const {rows:[w]}=await pool.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1',[org.id]);
      return send(res,200,{name:user.person.display_name,nexusId:user.person.nexus_id,...ownPlayerView(w?.state,user.person.nexus_id)});
    }
    if(req.method==='GET'&&path==='/api/profiles'){
      const allowed=user.orgs.filter(o=>!o.access.readOnly);if(!allowed.length)throw error(403,'Director access required');
      const {rows}=await pool.query('SELECT organization_id,state FROM nexus_mvp.workspaces WHERE organization_id=ANY($1::uuid[])',[allowed.map(o=>o.id)]);
      const scopes=allowed.map(o=>({org:o.name,state:projectWorkspace(rows.find(w=>w.organization_id===o.id)?.state,o.name,o.access)}));
      return send(res,200,{organizations:allowed.map(o=>o.name),profiles:authorizedProfiles(scopes)});
    }
    const backupMatch=path.match(/^\/api\/(backup|backup-validate)\/([0-9a-f-]+)$/i);
    if(backupMatch){
      const org=user.orgs.find(o=>o.id===backupMatch[2]&&o.access.manager);if(!org)throw error(403,'Organization management access required');
      if(req.method==='GET'&&backupMatch[1]==='backup'){
        const db=await pool.connect();try{await db.query('BEGIN');const g=await lockGlobal(db);
          const {rows:[w]}=await db.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1',[org.id]);
          const snapshot=makeBackup(org,Number(w?.revision??0),g.revision,withGlobalLocations(w?.state,org.name,g.locations));
          inspectBackup(snapshot,org);await db.query('COMMIT');return send(res,200,snapshot);
        }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
      }
      if(req.method==='POST'&&backupMatch[1]==='backup-validate'){
        if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
        const x=await body(req);try{return send(res,200,inspectBackup(x,org))}catch(e){throw error(422,e.message)}
      }
      throw error(405,'Method not allowed');
    }
    const adminMatch=path.match(/^\/api\/admin\/([0-9a-f-]+)$/i);
    if(adminMatch){
      const org=user.orgs.find(o=>o.id===adminMatch[1]&&o.access.manager);if(!org)throw error(403,'Organization management access required');
      if(req.method==='GET'){
        const members=(await memberRoles(pool,org.id)).map(m=>({membership_id:m.membership_id,nexus_id:m.nexus_id,display_name:m.display_name,roles:m.roles,access:accessPolicy(m.roles),editable:mayDelegate({...org,personId:user.person.id},m)}));
        const {rows:history}=await pool.query('SELECT h.created_at,p.display_name AS member,a.display_name AS actor,h.before_roles,h.after_roles FROM nexus_mvp.membership_role_history h JOIN nexus_import.nexus_organization_memberships m ON m.id=h.membership_id JOIN nexus_import.nexus_people p ON p.id=m.person_id JOIN nexus_import.nexus_people a ON a.id=h.actor_id WHERE h.organization_id=$1 ORDER BY h.id DESC LIMIT 100',[org.id]);
        return send(res,200,{members,history});
      }
      if(req.method!=='POST')throw error(405,'Method not allowed');
      if(!org.access.owner)throw error(403,'Only organization owners can delegate roles');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const x=await body(req);if(!x||typeof x.membershipId!=='string'||!uuid.test(x.membershipId)||x.confirmed!==true||!Array.isArray(x.expectedRoles))throw error(400,'Explicit role confirmation required');
      let roles;try{roles=normalizeDelegation(x.roles)}catch(e){throw error(400,e.message)}
      const db=await pool.connect();try{await db.query('BEGIN');await lockGlobal(db);
        const {rows:[locked]}=await db.query('SELECT id FROM nexus_import.nexus_organization_memberships WHERE id=$1 AND organization_id=$2 FOR UPDATE',[x.membershipId,org.id]);
        if(!locked)throw error(404,'Membership not found');
        const [target]=await memberRoles(db,org.id,x.membershipId);
        const access=await freshAccess(db,org.id,user.person.id,accessPolicy);
        if(!mayDelegate({access,personId:user.person.id},target))throw error(403,'Protected or ineligible membership');
        if(!same([...target.roles].sort(),[...x.expectedRoles].sort()))throw error(409,'Membership roles changed; refresh before editing');
        if(!same([...target.roles].sort(),roles)){
          await db.query('INSERT INTO nexus_mvp.membership_role_overrides(membership_id,roles,updated_by) VALUES($1,$2,$3) ON CONFLICT(membership_id) DO UPDATE SET roles=EXCLUDED.roles,updated_by=EXCLUDED.updated_by,updated_at=now()',[x.membershipId,roles,user.person.id]);
          await db.query('INSERT INTO nexus_mvp.membership_role_history(membership_id,organization_id,actor_id,before_roles,after_roles) VALUES($1,$2,$3,$4,$5)',[x.membershipId,org.id,user.person.id,target.roles,roles]);
        }
        await db.query('COMMIT');return send(res,200,{roles});
      }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
    }
    const auditMatch=path.match(/^\/api\/audit\/([0-9a-f-]+)$/i);
    if(req.method==='GET'&&auditMatch){
      const org=user.orgs.find(o=>o.id===auditMatch[1]&&o.access.manager);if(!org)throw error(403,'Organization management access required');
      const [revisions,operations]=await Promise.all([
        pool.query('SELECT a.revision::text,a.created_at,a.state_sha256,p.display_name AS actor FROM nexus_mvp.workspace_audit a JOIN nexus_import.nexus_people p ON p.id=a.actor_id WHERE a.organization_id=$1 ORDER BY a.revision DESC LIMIT 100',[org.id]),
        pool.query('SELECT a.event_id,a.match_id,a.action,a.revision::text,a.created_at,p.display_name AS actor FROM nexus_mvp.match_operations a JOIN nexus_import.nexus_people p ON p.id=a.actor_id WHERE a.organization_id=$1 ORDER BY a.revision DESC LIMIT 100',[org.id])]);
      return send(res,200,{revisions:revisions.rows,operations:operations.rows});
    }
    const tocLink=path.match(/^\/api\/toc-link\/([0-9a-f-]+)$/i);
    if(req.method==='POST'&&tocLink){
      const org=user.orgs.find(o=>o.id===tocLink[1]&&o.name==='Camarillo Darts'&&o.access.manager);if(!org)throw error(403,'Camarillo management access required');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const x=await body(req);if(!validTocLinkInput(x))throw error(400,'Select exact player IDs and explicitly confirm the match');
      const {rows:[link]}=await pool.query("INSERT INTO nexus_mvp.confirmed_toc_links(player_id,toc_id,source,actor_id) SELECT p.player_id,t.toc_id,'manual_confirmed',$3 FROM nexus_legacy.player_directory p CROSS JOIN nexus_legacy.toc_directory t WHERE p.player_id=$1 AND t.toc_id=$2 ON CONFLICT DO NOTHING RETURNING player_id,toc_id,confirmed_at",[x.playerId,x.tocId,user.person.id]);
      if(!link)throw error(409,'Player or TOC identity already linked, or record no longer exists. No link changed.');return send(res,200,link);
    }
    const tocSearch=path.match(/^\/api\/toc\/([0-9a-f-]+)$/i);
    if(req.method==='GET'&&tocSearch){
      const org=user.orgs.find(o=>o.id===tocSearch[1]&&o.name==='Camarillo Darts'&&!o.access.readOnly);
      if(!org)throw error(403,'No access to this archive');
      const params=new URL(req.url,'http://localhost').searchParams,q=(params.get('q')||'').trim().toLowerCase(),page=Number(params.get('page')||0);
      if(q.length<2||q.length>80||!Number.isInteger(page)||page<0||page>200)throw error(400,'Enter a search prefix of 2–80 characters');
      const prefix=q.replace(/[\\%_]/g,x=>'\\'+x)+'%';
      const {rows}=await pool.query("SELECT toc_id,player_name,ppd,mpr,rating,vendor_state,active,last_seen_at FROM nexus_legacy.toc_directory WHERE lower(player_name) LIKE $1 ORDER BY lower(player_name),toc_id LIMIT 51 OFFSET $2",[prefix,page*50]);
      return send(res,200,{rows:rows.slice(0,50),page,hasMore:rows.length>50});
    }
    const registryMatch=path.match(/^\/api\/player-directory\/([0-9a-f-]+)$/i);
    if(registryMatch){
      const org=user.orgs.find(o=>o.id===registryMatch[1]&&!o.access.readOnly);if(!org)throw error(403,'Director access required');
      if(req.method==='GET'){
        const params=new URL(req.url,'http://localhost').searchParams,refs=params.getAll('ref');
        if(refs.length){
          if(refs.length>40||refs.some(r=>!validPlayerRef(r)))throw error(400,'Use at most 40 valid player references');
          const {rows}=await pool.query('SELECT ref,player_id,name,source FROM nexus_mvp.player_registry WHERE ref=ANY($1::text[]) ORDER BY ref',[refs]);
          return send(res,200,{players:rows,hasMore:false});
        }
        const q=(params.get('q')??'').trim().slice(0,120),source=params.get('source')??'all',page=Number(params.get('page')??0);
        if(!['all','NEXUS','Camarillo archive'].includes(source)||!Number.isSafeInteger(page)||page<0||page>1000)throw error(400,'Invalid directory filter or page');
        const {rows}=await pool.query("SELECT ref,player_id,name,source FROM nexus_mvp.player_registry WHERE (position(lower($1) in lower(name||' '||player_id))>0 OR $1='') AND ($2='all' OR source=$2) ORDER BY CASE WHEN source='NEXUS' THEN 0 ELSE 1 END,name,player_id LIMIT 51 OFFSET $3",[q,source,page*50]);
        return send(res,200,{players:rows.slice(0,50),hasMore:rows.length>50,page});
      }
      if(req.method!=='POST')throw error(405,'Method not allowed');
      if(!org.access.manager)throw error(403,'Organization manager access required to create player profiles');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const c=await body(req);if(typeof c?.name!=='string')throw error(400,'Player name required');let name;try{name=cleanPlayerName(c.name)}catch(e){throw error(422,e.message)}
      const db=await pool.connect();try{await db.query('BEGIN');const access=await freshAccess(db,org.id,user.person.id,accessPolicy);if(!access.manager)throw error(403,'Management access revoked');
        const {rows:[player]}=await db.query('SELECT ref,player_id,name,source FROM nexus_mvp.create_directory_player($1)',[name]);
        await db.query('COMMIT');return send(res,200,{player});
      }catch(e){await db.query('ROLLBACK');if(e.code==='23505')throw error(409,'A player with this name already exists. Select the existing record or request identity review.');throw e;}finally{db.release()}
    }
    const catalogMatch=path.match(/^\/api\/catalog\/([0-9a-f-]+)$/i);
    if(req.method==='GET'&&catalogMatch){
      const org=user.orgs.find(o=>o.id===catalogMatch[1]&&!o.access.readOnly);
      if(!org)throw error(403,'No access to this organization');
      const [players,venues,competitions,templates]=await Promise.all([
        pool.query("SELECT DISTINCT p.nexus_id,p.display_name FROM nexus_import.nexus_people p JOIN nexus_import.nexus_organization_memberships m ON m.person_id=p.id WHERE m.organization_id=$1 AND m.status='active' AND p.status='active' AND p.is_test=false ORDER BY p.display_name,p.nexus_id",[org.id]),
        pool.query("SELECT id,name,city,state,address_line1,address_line2,postal_code,country_code,website_url,status,latitude,longitude,research,platforms FROM nexus_mvp.venue_directory ORDER BY name,id"),
        pool.query("SELECT id,name,competition_type,competition_mode,dart_type,status FROM nexus_import.nexus_competitions WHERE organization_id=$1 ORDER BY name",[org.id]),
        pool.query("SELECT id,name,competition_type,competition_mode,dart_type FROM nexus_import.nexus_competition_templates WHERE organization_id=$1 AND active=true ORDER BY name",[org.id])
      ]);
      const legacy=org.name==='Camarillo Darts'?await pool.query('SELECT * FROM nexus_legacy.player_directory ORDER BY display_name,player_id'): {rows:[]};
      const ratings=org.name==='Camarillo Darts'?await pool.query('SELECT * FROM nexus_legacy.rating_directory ORDER BY captured_at DESC,player_id'): {rows:[]};
      const links=org.name==='Camarillo Darts'?await pool.query('SELECT l.player_id,l.toc_id,l.source,l.confirmed_at,t.ppd,t.mpr,t.last_seen_at FROM nexus_mvp.confirmed_toc_links l JOIN nexus_legacy.toc_directory t USING(toc_id)'):{rows:[]};
      return send(res,200,{players:players.rows,venues:venues.rows,competitions:competitions.rows,templates:templates.rows,legacyPlayers:mergeTocEvidence(legacy.rows,links.rows),ratingHistory:ratings.rows});
    }
    const scoreMatch=path.match(/^\/api\/score\/([0-9a-f-]+)$/i);
    if(req.method==='POST'&&scoreMatch){
      const org=user.orgs.find(o=>o.id===scoreMatch[1]&&(!o.access.readOnly||o.access.scorer));
      if(!org)throw error(403,'No access to this organization');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
      const cmd=await body(req);
      if(!cmd||!uuid.test(cmd.operationId)||typeof cmd.eventId!=='string'||cmd.eventId.length>150||typeof cmd.matchId!=='string'||cmd.matchId.length>150||!['start','assign','release','visit','undo','confirm','walkover','withdraw_entry','concede_active'].includes(cmd.action))throw error(400,'Invalid score command');
      const requestHash=createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
      const db=await pool.connect();
      try{
        await db.query('BEGIN');
        const g=await lockGlobal(db);org.access=await freshAccess(db,org.id,user.person.id,accessPolicy);if(org.access.readOnly&&!org.access.scorer)throw error(403,'Scoring access was revoked');const otherBookings=await bookings(db,org.id),meta=await directoryMeta(db,g,org.id);
        const {rows:[w]}=await db.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1 FOR UPDATE',[org.id]);
        if(!w)throw error(404,'Create a competition first');
        w.state=withGlobalLocations(w.state,org.name,g.locations);
        const event=w.state.events.find(e=>e.id===cmd.eventId),scoringMatch=event?.matches.find(m=>m.id===cmd.matchId);if(!event||(!canManageMode(org.access,event.mode)&&!(org.access.scorer&&['visit','undo','confirm'].includes(cmd.action))))throw error(403,'Competition outside your scoring role');
        const {rows:[existing]}=await db.query('SELECT actor_id,request_hash,result FROM nexus_mvp.match_operations WHERE organization_id=$1 AND operation_id=$2',[org.id,cmd.operationId]);
        if(existing){
          if(existing.actor_id!==user.person.id||existing.request_hash!==requestHash)throw error(409,'Operation ID already used');
          await db.query('COMMIT');return send(res,200,{revision:Number(w.revision),state:projectWorkspace(w.state,org.name,org.access),...meta,...existing.result,duplicate:true});
        }
        if(!canScore(org.access,event,scoringMatch,cmd.action))throw error(403,'Only directors may manage competitions; scorers may score assigned, started matches.');
        let result;try{result=applyMatchCommand(w.state,cmd,otherBookings)}catch(e){throw error(409,e.message)}
        if(!validateWorkspace(w.state,org.name))throw error(422,'Match command failed integrity checks');
        const state=JSON.stringify({...w.state,locations:[]});
        const {rows:[updated]}=await db.query('UPDATE nexus_mvp.workspaces SET state=$2::jsonb,revision=revision+1,updated_by=$3,updated_at=now() WHERE organization_id=$1 RETURNING revision::text',[org.id,state,user.person.id]);
        const revision=Number(updated.revision);
        await db.query('INSERT INTO nexus_mvp.workspace_audit(organization_id,revision,actor_id,state_sha256) VALUES($1,$2,$3,$4)',[org.id,revision,user.person.id,createHash('sha256').update(state).digest('hex')]);
        await db.query('INSERT INTO nexus_mvp.match_operations(organization_id,operation_id,actor_id,event_id,match_id,action,request_hash,revision,result) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)',[org.id,cmd.operationId,user.person.id,cmd.eventId,cmd.matchId,cmd.action,requestHash,revision,JSON.stringify(result)]);
        await db.query('COMMIT');return send(res,200,{revision,state:projectWorkspace(w.state,org.name,org.access),...meta,...result});
      }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
    }
    const match=path.match(/^\/api\/workspace\/([0-9a-f-]+)$/i);
    if(!match||!uuid.test(match[1]))return send(res,404,{error:'Not found'});
    const org=user.orgs.find(o=>o.id===match[1]);
    if(!org)throw error(403,'No access to this organization');
    if(req.method==='GET'){
      const db=await pool.connect();
      try{await db.query('BEGIN');const g=await lockGlobal(db),meta=await directoryMeta(db,g,org.id);
        const {rows:[w]}=await db.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1',[org.id]);
        const state=projectWorkspace(withGlobalLocations(w?.state,org.name,g.locations),org.name,org.access);
        await db.query('COMMIT');return send(res,200,{revision:Number(w?.revision??0),state,...meta});
      }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
    }
    if(req.method!=='PUT')return send(res,405,{error:'Method not allowed'});
    if(org.access.readOnly)throw error(403,'This membership has read-only competition access');
    if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'JSON required');
    const data=await body(req);
    if(!Number.isSafeInteger(data.revision)||data.revision<0)throw error(400,'Invalid revision');
    if(!Number.isSafeInteger(data.locationRevision)||data.locationRevision<1)throw error(409,'Refresh NEXUS to use the shared location directory.');
    if(!data.state||data.state.org!==org.name)throw error(400,'Invalid or cross-organization workspace');
    const db=await pool.connect();
    try{
      await db.query('BEGIN');
      let g=await lockGlobal(db);org.access=await freshAccess(db,org.id,user.person.id,accessPolicy);if(org.access.readOnly)throw error(403,'Write access was revoked');if(g.revision!==data.locationRevision)throw error(409,'Shared locations changed. Export unsaved work and reload; no changes were overwritten.');
      const {rows:[prior]}=await db.query('SELECT revision::text,state FROM nexus_mvp.workspaces WHERE organization_id=$1 FOR UPDATE',[org.id]);
      const priorState=withGlobalLocations(prior?.state,org.name,g.locations);
      if(Number(prior?.revision??0)!==data.revision)throw error(409,'Workspace has changed. Export unsaved work and reload; no changes were overwritten.');
      let merged;try{merged=mergeWorkspace(priorState,data.state,org.name,org.access,same)}catch(e){throw error(403,e.message)}
      if(!same(g.locations,merged.locations??[])){
        if(!org.access.manager)throw error(403,'Only organization managers can edit shared locations.');
        if(!preserveVerification(g.locations,merged.locations))throw error(422,'Use the audited venue verification workflow.');
        if(!validateGlobalChange(g.locations,merged.locations,await bookings(db),same))throw error(422,'Shared location changes would duplicate an address, remove a venue, or affect active board assignments.');
        g=await changeGlobal(db,g,merged.locations,user.person.id,org.id);
      }
      if(!org.access.manager&&(merged.drafts??[]).some(d=>d.kind==='league_playoff'&&!(priorState.drafts??[]).some(p=>p.id===d.id)))throw error(403,'Only organization managers can create playoffs.');
      if(!validateWorkspace(merged,org.name))throw error(400,'Invalid workspace');
      if(merged.events.some(e=>!prior?.state?.events.some(x=>x.id===e.id)&&!e.draftId))throw error(422,'Launch new competitions from registration.');
      const state=JSON.stringify({...merged,locations:[]});
      await verifyPlayerRefs(db,org,prior?.state,merged);
      if(!validateSnapshotMatchChanges(prior?.state,merged,same))throw error(422,'Use the match scoring controls to change board assignments and results. Refresh NEXUS if you are using an older release.');
      if(!validateTransition(prior?priorState:null,merged))throw error(422,'Competition rules, entrants and confirmed results are locked. Corrections require an audited workflow.');
      const result=data.revision===0?
        await db.query('INSERT INTO nexus_mvp.workspaces(organization_id,revision,state,updated_by) VALUES($1,1,$2::jsonb,$3) ON CONFLICT(organization_id) DO NOTHING RETURNING revision::text',[org.id,state,user.person.id]):
        await db.query('UPDATE nexus_mvp.workspaces SET revision=revision+1,state=$2::jsonb,updated_by=$3,updated_at=now() WHERE organization_id=$1 AND revision=$4 RETURNING revision::text',[org.id,state,user.person.id,data.revision]);
      if(!result.rowCount)throw error(409,'Workspace has changed. Export unsaved work and reload; no changes were overwritten.');
      const revision=Number(result.rows[0].revision);
      await db.query('INSERT INTO nexus_mvp.workspace_audit(organization_id,revision,actor_id,state_sha256) VALUES($1,$2,$3,$4)',[org.id,revision,user.person.id,createHash('sha256').update(state).digest('hex')]);
      await db.query('COMMIT');
      return send(res,200,{revision,locationRevision:g.revision});
    }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
  }catch(e){if(!e.status)console.error('Request failed',e.code||e.name);send(res,e.status||503,{error:e.status?e.message:'Service unavailable; retry or contact NEXUS administrator.'})}
});
return server;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const {DATABASE_URL,NEON_AUTH_BASE_URL,NEON_AUTH_JWKS_URL}=process.env;
 if(!DATABASE_URL||!NEON_AUTH_BASE_URL||!NEON_AUTH_JWKS_URL)throw Error('Missing server environment configuration');
 const pool=new pg.Pool({connectionString:DATABASE_URL,max:5,connectionTimeoutMillis:12000,statement_timeout:10000});
 createNexusServer({pool,authBaseUrl:NEON_AUTH_BASE_URL,jwks:createRemoteJWKSet(new URL(NEON_AUTH_JWKS_URL))}).listen(Number(process.env.PORT||8787),'0.0.0.0',()=>console.log('NEXUS production MVP started'));
}


