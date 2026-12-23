import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {handlePublicChampionship} from './championship-route.mjs';import {demoAt} from './championship-demo.mjs';import {schedule} from './championship-calendar.mjs';
test('unauthenticated registration and restricted tablet route, optimistic revision and audit redaction',async()=>{
 let state=demoAt(0).state,rev=0;const ops=new Map(),token='a'.repeat(64);
 const query=async(sql,args)=>{let rows=[];
  if(sql.includes('pg_advisory')||['BEGIN','COMMIT','ROLLBACK'].includes(sql)){}
  else if(sql.startsWith('SELECT revision::text,state FROM'))rows=[{revision:String(rev),state:structuredClone(state)}];
  else if(sql.startsWith('SELECT id,location_id,first_date'))rows=schedule.map(x=>({id:x.id,location_id:x.venueId,first_date:x.date,start_time:x.time,active:true,event_options:{moneyAdded:x.promised===null?null:x.promised/100}}));
  else if(sql.startsWith('SELECT locations'))rows=[{locations:schedule.map(x=>({id:x.venueId,name:x.venue}))}];
  else if(sql.startsWith('SELECT request_hash FROM')){if(ops.has(args[1]))rows=[ops.get(args[1])];}
  else if(sql.startsWith('INSERT INTO nexus_mvp.city_championships')){rev=args[1];state=JSON.parse(args[2]);}
  else if(sql.startsWith('INSERT INTO nexus_mvp.city_championship_public_operations'))ops.set(args[1],{request_hash:args[3],command:JSON.parse(args[4])});
  else throw Error('Unexpected SQL '+sql);
  return {rows};
 };
 const db={query,release(){}},pool={query,connect:async()=>db},call=(method,c,origin='https://nexus.omnidite.com')=>handlePublicChampionship({req:{method,headers:{'content-type':'application/json',origin},socket:{remoteAddress:'test'}},res:{},pool,send:(_,status,v)=>({status,...v}),error:(status,message)=>Object.assign(Error(message),{status}),body:async()=>structuredClone(c)});
 const eventId=state.events[0].id;
 const req={action:'request',eventId,name:'Guest Visitor',revision:0,operationId:randomUUID()};
 assert.equal((await call('POST',req)).ok,true);assert.equal((await call('POST',req)).duplicate,true);assert.equal(state.events[0].requests.length,2);
 assert.ok(!JSON.stringify(await call('GET')).includes('Guest Visitor'));
 assert.ok(!JSON.stringify([...ops.values()]).includes('Guest Visitor'));
 await assert.rejects(call('POST',{...req,operationId:randomUUID(),revision:1},'https://foreign.example'),{status:403});
 await assert.rejects(call('POST',{...req,operationId:randomUUID(),revision:0}),{status:409});
 const d=demoAt(2);state=d.state;const match=state.events[0].groupMatches.find(m=>m.board);match.tabletHash=createHash('sha256').update(token).digest('hex');const scope={eventId,phase:'groups',matchId:match.id,token};
 await assert.rejects(call('POST',{...scope,token:'b'.repeat(64),action:'tablet-view'}),{status:403});
 const t=await call('POST',{...scope,action:'tablet-view'});assert.equal(t.tablet.board,1);
 await assert.rejects(call('POST',{...scope,action:'assign'}),{status:400});
 const start=await call('POST',{...scope,action:'start-leg',starter:t.tablet.players[0].id,coinTossWinner:t.tablet.players[0].id,revision:1,matchRevision:t.tablet.matchRevision,operationId:randomUUID()});
 const dart=await call('POST',{...scope,action:'dart',dart:{n:20,m:3},revision:1,matchRevision:start.tablet.matchRevision,operationId:randomUUID()});assert.equal(dart.tablet.score.remaining[0],441);
 await assert.rejects(call('POST',{...scope,action:'dart',dart:{n:20,m:3},revision:dart.revision,matchRevision:start.tablet.matchRevision,operationId:randomUUID()}),{status:409});
 assert.ok(!JSON.stringify([...ops.values()]).includes(token));
 assert.ok(!JSON.stringify(await call('GET')).includes('nexus:DEMO'));
});
