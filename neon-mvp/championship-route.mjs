import {createHash,timingSafeEqual} from 'node:crypto';
import {newChampionship,applyChampionship,championshipView,requestRegistration,publicChampionshipView} from './championship.mjs';
import {schedule,syncCalendar} from './championship-calendar.mjs';
import {findMatch,scoreboard} from './championship-live.mjs';
import {freshAccess} from './permissions.mjs';
import {accessPolicy} from './access.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCD='ac8bacf3-9ac4-4a8c-b88d-bd1e0ad85347';
const tokenOk=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const hash=t=>createHash('sha256').update(t).digest('hex');
async function currentState(db,r){
 const {rows}=await db.query('SELECT id,location_id,first_date::text,start_time::text,active,event_options FROM nexus_mvp.public_event_listings WHERE id=ANY($1::uuid[])',[schedule.map(x=>x.id)]);
 const {rows:[g]}=await db.query('SELECT locations FROM nexus_mvp.global_locations WHERE singleton=true');
 return syncCalendar(r?.state??newChampionship(),rows,g?.locations??[]);
}
const select='SELECT revision::text,state FROM nexus_mvp.city_championships WHERE organization_id=$1';
export async function handleChampionship({req,res,pool,user,orgId,send,error,body}){
 const org=user.orgs.find(o=>o.id===orgId&&o.name==='Space City Darts');
 if(!org)throw error(403,'Space City Darts membership required');
 const actor=access=>({ref:'nexus:'+user.person.nexus_id,owner:access.owner,director:access.modes.includes('Tournament')});
 const view=(r,a,state)=>({revision:Number(r?.revision??0),championship:championshipView(state??r?.state??newChampionship(),a)});
 if(req.method==='GET'){const {rows:[r]}=await pool.query(select,[org.id]);return send(res,200,view(r,actor(org.access),await currentState(pool,r)));}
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
  if(c.action==='register'||c.action==='review-request'&&c.accept){
   if(!a.director&&c.ref!==a.ref)throw error(403,'Register only your own player profile');
   if(typeof c.ref!=='string'||!c.ref.startsWith('nexus:')||c.ref.length>106)throw error(422,'Choose a permanent NEXUS player ID');
   const {rows:[player]}=await db.query('SELECT ref,name FROM nexus_mvp.player_registry WHERE ref=$1',[c.ref]);
   if(!player)throw error(422,'Player does not exist in the shared NEXUS directory');
   c.name=player.name;
  }
  if(c.action==='assign'){if(!tokenOk(c.tabletToken))throw error(422,'Secure tablet token required');c.tabletHash=hash(c.tabletToken);delete c.tabletToken;c.now=new Date().toISOString();}
  let state;try{state=applyChampionship(await currentState(db,r),c,a)}catch(e){throw error(422,e.message)}
  const revision=Number(r?.revision??0)+1;
  await db.query('INSERT INTO nexus_mvp.city_championships(organization_id,revision,state) VALUES($1,$2,$3::jsonb) ON CONFLICT(organization_id) DO UPDATE SET revision=EXCLUDED.revision,state=EXCLUDED.state,updated_at=now()',[org.id,revision,JSON.stringify(state)]);
  await db.query('INSERT INTO nexus_mvp.city_championship_operations(organization_id,operation_id,actor_id,revision,request_hash,command) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[org.id,c.operationId,user.person.id,revision,requestHash,JSON.stringify(c)]);
  await db.query('COMMIT');return send(res,200,view({revision,state},a));
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release();}
}

// Same-origin public endpoints; no account or private player IDs are exposed.
const rate=new Map();
function limit(req,kind){
 const key=kind+':'+(req.socket?.remoteAddress??'unknown'),now=Date.now();
 for(const [k,v] of rate)if(v.until<now)rate.delete(k);
 const old=rate.get(key)??{count:0,until:now+60000};old.count++;rate.set(key,old);
 return old.count<=(kind==='registration'?60:1200);
}
function tabletView(state,c){
 const e=state.events.find(x=>x.id===c.eventId);if(!e)throw Error('Unknown event');
 const {m,ids,phase}=findMatch(e,c.phase,c.matchId);
 if(!tokenOk(c.token)||typeof m.tabletHash!=='string'||!tokenOk(m.tabletHash)||!timingSafeEqual(Buffer.from(hash(c.token),'hex'),Buffer.from(m.tabletHash,'hex'))||!m.board||m.result)throw Error('Board scoring link expired or invalid');
 return {eventId:e.id,matchId:m.id,phase,board:m.board,matchRevision:m.scoreRevision??0,players:ids.map(id=>({id,name:e.entries.find(p=>p.id===id)?.name??'Player'})),score:scoreboard(m,ids),cork:m.live?m.cork:null};
}
export async function handlePublicChampionship({req,res,pool,send,error,body}){
 if(req.method==='GET'){
  const {rows:[r]}=await pool.query(select,[SCD]);return send(res,200,{revision:Number(r?.revision??0),championship:publicChampionshipView(await currentState(pool,r))});
 }
 if(req.method!=='POST')throw error(405,'Method not allowed');
 if(!String(req.headers['content-type']??'').startsWith('application/json'))throw error(415,'JSON required');
 if(req.headers.origin&&req.headers.origin!=='https://nexus.omnidite.com')throw error(403,'Use the NEXUS championship site');
 const c=await body(req);if(!c||!['request','tablet-view','start-leg','dart','undo-dart','confirm-leg'].includes(c.action))throw error(400,'Invalid command');
 if(!limit(req,c.action==='request'?'registration':'tablet'))throw error(429,'Too many requests. Wait a minute.');
 if(c.action==='tablet-view'){
  const {rows:[r]}=await pool.query(select,[SCD]);try{return send(res,200,{revision:Number(r?.revision??0),tablet:tabletView(r?.state??newChampionship(),c)})}catch(e){throw error(403,e.message)}
 }
 if(!uuid.test(c.operationId??'')||!Number.isSafeInteger(c.revision)||c.revision<0)throw error(400,'Operation ID and revision required');
 const requestHash=hash(JSON.stringify(c)),db=await pool.connect();
 try{
  await db.query('BEGIN');await db.query("SELECT pg_advisory_xact_lock(hashtextextended('nexus-city-singles:'||$1::text,0))",[SCD]);
  const {rows:[r]}=await db.query(select+' FOR UPDATE',[SCD]);
  const {rows:[prior]}=await db.query('SELECT request_hash FROM nexus_mvp.city_championship_public_operations WHERE organization_id=$1 AND operation_id=$2',[SCD,c.operationId]);
  if(prior){if(prior.request_hash!==requestHash)throw error(409,'Operation ID already used');await db.query('COMMIT');return send(res,200,{ok:true,duplicate:true,revision:Number(r?.revision??0)});}
  if(c.action==='request'&&Number(r?.revision??0)!==c.revision)throw error(409,'Championship changed; refresh and retry');
  const previous=await currentState(db,r);let state,audit;
  if(c.action==='request'){
   try{state=requestRegistration(previous,{...c,requestId:c.operationId})}catch(e){throw error(422,e.message)}
   audit={action:'request',eventId:c.eventId,requestId:c.operationId}; // name and optional ID are stored only on the private request
  }else{
   let tablet;try{tablet=tabletView(previous,c)}catch(e){throw error(403,e.message)}
   if(!Number.isSafeInteger(c.matchRevision)||c.matchRevision!==tablet.matchRevision)throw error(409,'This board score changed; refresh and retry');
   audit={action:c.action,eventId:c.eventId,phase:c.phase,matchId:c.matchId,...(c.dart?{dart:c.dart}:{}),...(c.starter?{starter:c.starter}:{}),...(c.coinTossWinner?{coinTossWinner:c.coinTossWinner}:{})};
   try{state=applyChampionship(previous,audit,{tablet:c.phase+'|'+c.matchId})}catch(e){throw error(422,e.message)}
  }
  const revision=Number(r?.revision??0)+1;
  await db.query('INSERT INTO nexus_mvp.city_championships(organization_id,revision,state) VALUES($1,$2,$3::jsonb) ON CONFLICT(organization_id) DO UPDATE SET revision=EXCLUDED.revision,state=EXCLUDED.state,updated_at=now()',[SCD,revision,JSON.stringify(state)]);
  await db.query('INSERT INTO nexus_mvp.city_championship_public_operations(organization_id,operation_id,revision,request_hash,command) VALUES($1,$2,$3,$4,$5::jsonb)',[SCD,c.operationId,revision,requestHash,JSON.stringify(audit)]);
  let tablet=null;if(c.action!=='request'){try{tablet=tabletView(state,c)}catch{/* Completed match: capability revoked. */}}
  await db.query('COMMIT');return send(res,200,{ok:true,revision,tablet});
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release();}
}
