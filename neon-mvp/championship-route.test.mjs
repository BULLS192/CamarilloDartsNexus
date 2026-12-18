import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {handleChampionship} from './championship-route.mjs';import {schedule} from './championship-calendar.mjs';import {accessPolicy} from './access.mjs';
const orgId='ac8bacf3-9ac4-4a8c-b88d-bd1e0ad85347';
test('separate persisted endpoint: authorization, identity, optimistic lock, idempotency, audit and member projection',async()=>{
 let state=null,rev=0;const ops=new Map();const role=['owner'];let active=true;
 const query=async(sql,args)=>{let rows=[];
  if(sql.includes('pg_advisory')||['BEGIN','COMMIT','ROLLBACK'].includes(sql)){}
  else if(sql.startsWith('SELECT m.id FROM'))rows=active?[{id:'m'}]:[];
  else if(sql.startsWith('SELECT CASE WHEN bool_or'))rows=[{roles:role}];
  else if(sql.startsWith('SELECT revision::text,state FROM'))rows=state?[{revision:String(rev),state:structuredClone(state)}]:[];
  else if(sql.startsWith('SELECT id,location_id,first_date'))rows=schedule.map(x=>({id:x.id,location_id:x.venueId,first_date:x.date,start_time:x.time,active:true,event_options:{moneyAdded:x.promised===null?null:x.promised/100}}));
  else if(sql.startsWith('SELECT locations'))rows=[{locations:schedule.map(x=>({id:x.venueId,name:x.venue}))}];
  else if(sql.startsWith('SELECT actor_id,request_hash')){if(ops.has(args[1]))rows=[ops.get(args[1])];}
  else if(sql.startsWith('SELECT ref,name FROM')){if(args[0]==='nexus:NX-0000001')rows=[{ref:args[0],name:'Directory Player'}];}
  else if(sql.startsWith('INSERT INTO nexus_mvp.city_championships')){rev=args[1];state=JSON.parse(args[2]);}
  else if(sql.startsWith('INSERT INTO nexus_mvp.city_championship_operations'))ops.set(args[1],{actor_id:args[2],request_hash:args[4],command:JSON.parse(args[5])});
  else throw Error('Unexpected SQL '+sql);
  return {rows};
 };
 const db={query,release(){}},pool={query,connect:async()=>db};
 const person={id:randomUUID(),nexus_id:'NX-0000001'},user={person,orgs:[{id:orgId,name:'Space City Darts',access:accessPolicy(role)}]};
 const call=(method,c,actor=user,id=orgId)=>handleChampionship({req:{method,headers:{'content-type':'application/json'}},res:{},pool,user:actor,orgId:id,send:(_,status,v)=>({status,...v}),error:(status,message)=>Object.assign(Error(message),{status}),body:async()=>structuredClone(c)});
 const initial=await call('GET');assert.equal(initial.championship.events.length,17);assert.equal(initial.revision,0);
 await assert.rejects(call('GET',null,{...user,orgs:[{id:orgId,name:'Camarillo Darts',access:accessPolicy(role)}]}),{status:403});
 const eventId=initial.championship.events[0].id,c={eventId,action:'open',revision:0,operationId:randomUUID()};
 const a=await call('POST',c);assert.equal(a.revision,1);assert.equal((await call('POST',c)).revision,1);assert.equal(ops.size,1);
 await assert.rejects(call('POST',{...c,operationId:randomUUID()}),{status:409});
 role.splice(0,1,'player');user.orgs[0].access=accessPolicy(role);
 await assert.rejects(call('POST',{eventId,action:'register',ref:'nexus:someone',revision:1,operationId:randomUUID()}),{status:403});
 const reg=await call('POST',{eventId,action:'register',ref:'nexus:NX-0000001',name:'Forged name',revision:1,operationId:randomUUID()});
 assert.equal(reg.championship.events[0].entries[0].name,'Directory Player');assert.equal(reg.championship.events[0].added,undefined);assert.equal(ops.size,2);
 active=false;await assert.rejects(call('POST',{eventId,action:'withdraw',ref:'nexus:NX-0000001',revision:2,operationId:randomUUID()}),{status:403});
});
