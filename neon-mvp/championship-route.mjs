import {createHash} from 'node:crypto';
import {newChampionship,applyChampionship,championshipView} from './championship.mjs';
import {freshAccess} from './permissions.mjs';
import {accessPolicy} from './access.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const select='SELECT revision::text,state FROM nexus_mvp.city_championships WHERE organization_id=$1';
export async function handleChampionship({req,res,pool,user,orgId,send,error,body}){
 const org=user.orgs.find(o=>o.id===orgId&&o.name==='Space City Darts');
 if(!org)throw error(403,'Space City Darts membership required');
 const actor=access=>({ref:'nexus:'+user.person.nexus_id,owner:access.owner,director:access.modes.includes('Tournament')});
 const view=(r,a)=>({revision:Number(r?.revision??0),championship:championshipView(r?.state??newChampionship(),a)});
 if(req.method==='GET'){const {rows:[r]}=await pool.query(select,[org.id]);return send(res,200,view(r,actor(org.access)));}
 if(req.method!=='POST')throw error(405,'Method not allowed');
 if(!String(req.headers['content-type']??'').startsWith('application/json'))throw error(415,'JSON required');
 const c=await body(req);
 if(!c||!uuid.test(c.operationId??'')||!Number.isSafeInteger(c.revision)||c.revision<0)throw error(400,'Operation ID and revision required');
 const requestHash=createHash('sha256').update(JSON.stringify(c)).digest('hex'),db=await pool.connect();
 try{
  await db.query('BEGIN');
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('nexus-city-singles:'||$1::text,0))",[org.id]);
  // Require a current, active membership for every command, including self-registration.
  const {rows:[member]}=await db.query("SELECT m.id FROM nexus_import.nexus_organization_memberships m JOIN nexus_import.nexus_organizations o ON o.id=m.organization_id JOIN nexus_import.nexus_people p ON p.id=m.person_id WHERE m.organization_id=$1 AND m.person_id=$2 AND m.status='active' AND o.status='active' AND p.status='active' AND NOT p.is_test",[org.id,user.person.id]);
  if(!member)throw error(403,'Membership is no longer active');
  const access=await freshAccess(db,org.id,user.person.id,accessPolicy),a=actor(access);
  const {rows:[r]}=await db.query(select+' FOR UPDATE',[org.id]);
  const {rows:[prior]}=await db.query('SELECT actor_id,request_hash FROM nexus_mvp.city_championship_operations WHERE organization_id=$1 AND operation_id=$2',[org.id,c.operationId]);
  if(prior){
   if(prior.actor_id!==user.person.id||prior.request_hash!==requestHash)throw error(409,'Operation ID already used');
   await db.query('COMMIT');return send(res,200,view(r,a));
  }
  if(Number(r?.revision??0)!==c.revision)throw error(409,'Championship changed on another device');
  if(c.action==='register'){
   if(!a.director&&c.ref!==a.ref)throw error(403,'Register only your own player profile');
   if(typeof c.ref!=='string'||!c.ref.startsWith('nexus:')||c.ref.length>106)throw error(422,'Choose a permanent NEXUS player ID');
   const {rows:[player]}=await db.query('SELECT ref,name FROM nexus_mvp.player_registry WHERE ref=$1',[c.ref]);
   if(!player)throw error(422,'Player does not exist in the shared NEXUS directory');
   c.name=player.name;
  }
  let state;try{state=applyChampionship(r?.state,c,a)}catch(e){throw error(422,e.message)}
  const revision=c.revision+1;
  await db.query('INSERT INTO nexus_mvp.city_championships(organization_id,revision,state) VALUES($1,$2,$3::jsonb) ON CONFLICT(organization_id) DO UPDATE SET revision=EXCLUDED.revision,state=EXCLUDED.state,updated_at=now()',[org.id,revision,JSON.stringify(state)]);
  await db.query('INSERT INTO nexus_mvp.city_championship_operations(organization_id,operation_id,actor_id,revision,request_hash,command) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[org.id,c.operationId,user.person.id,revision,requestHash,JSON.stringify(c)]);
  await db.query('COMMIT');return send(res,200,view({revision,state},a));
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release();}
}
