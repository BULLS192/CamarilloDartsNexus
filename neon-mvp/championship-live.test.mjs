import test from 'node:test';import assert from 'node:assert/strict';import {demoAt,demoActor} from './championship-demo.mjs';import {applyChampionship,publicChampionshipView,championshipView,requestRegistration} from './championship.mjs';import {schedule,syncCalendar} from './championship-calendar.mjs';import {graphicBracket,scorePanel} from './championship-display.mjs';
const go=(s,eventId,action,c={},actor=demoActor)=>applyChampionship(s,{eventId,action,...c},actor,()=>.37);
test('all 11 isolated demo checkpoints, group live darts, corrections, reconciliation and final',()=>{
 for(let i=-1;i<=10;i++){const d=demoAt(i);assert.equal(d.championship.events.length,17)}
 const leg=demoAt(3),e=leg.championship.events[0],m=e.matches.find(m=>m.board);assert.equal(m.live.remaining[0],441);assert.equal(m.live.pending.length,1);
 const done=demoAt(4).state.events[0].groupMatches.find(m=>m.live);assert.equal(done.live.completed.length,3);assert.equal(done.live.completed[2].leg.remaining[0],0);
 const fix=demoAt(7).championship.events[0];assert.ok(fix.lastCorrection.invalidated.includes('third'));assert.ok(fix.lastCorrection.invalidated.length>=2);
 const settled=demoAt(9).championship;assert.equal(settled.fund,1700);assert.equal(settled.qualified.length,1);assert.equal(settled.events[0].awards.reduce((n,a)=>n+a.cents,0),16300);
 const final=demoAt(10).championship.events.at(-1);assert.equal(final.status,'complete');assert.equal(final.awards[0].cents,8400);
});
test('board calls reject same board and same player; tablet scope enforced; undo pending and full visit',()=>{
 const d=demoAt(3),e=d.championship.events[0],m=e.matches.find(m=>m.board),scope={phase:m.phase,matchId:m.id},other=e.matches.find(x=>x.id!==m.id&&x.ids.some(i=>m.ids.includes(i)));let s=d.state;
 const tablet={tablet:m.phase+'|'+m.id};
 assert.throws(()=>go(s,e.id,'assign',{phase:other.phase,matchId:other.id,board:2}),/already called/);
 assert.throws(()=>go(s,e.id,'assign',{phase:other.phase,matchId:other.id,board:1}),/occupied/);
 assert.throws(()=>go(s,e.id,'dart',{...scope,dart:{n:20,m:3}},{tablet:'wrong'}),/permission/);
 assert.throws(()=>go(s,e.id,'dart',{...scope,dart:{n:25,m:3}},tablet),/Invalid dart/);
 assert.throws(()=>go(s,e.id,'release',scope),/started/);
 s=go(s,e.id,'undo-dart',scope,tablet);assert.equal(championshipView(s,demoActor).events[0].matches[0].live.pending.length,0);
 for(let i=0;i<3;i++)s=go(s,e.id,'dart',{...scope,dart:{n:20,m:3}},tablet);
 s=go(s,e.id,'undo-dart',scope,tablet);assert.equal(championshipView(s,demoActor).events[0].matches[0].live.remaining[0],381);
 assert.throws(()=>go(s,e.id,'score',{...scope,winners:[m.ids[0],m.ids[0],m.ids[0]]}),/live editing/);
});
test('correction requires toggle, reason, and acknowledgement if downstream matches are affected',()=>{
 const d=demoAt(6),e=d.championship.events[0],m=e.matches.find(x=>x.phase==='bracket'&&x.round===1),c={phase:'bracket',matchId:m.id,winners:[m.result.loser,m.result.loser],reason:'Verified result'};
 assert.throws(()=>go(d.state,e.id,'correct-match',c),/Enable live editing/);
 const s=go(d.state,e.id,'live-edit',{enabled:true});assert.throws(()=>go(s,e.id,'correct-match',c),/downstream/);
 assert.equal(go(s,e.id,'correct-match',{...c,cascade:true}).events[0].lastCorrection.match,m.id);
});
test('calendar amendments follow changed schedule before play, hold in active events; archive blocks registration',()=>{
 const rows=schedule.map(x=>({id:x.id,location_id:x.venueId,first_date:x.date,start_time:x.time,active:true,event_options:{moneyAdded:x.promised===null?null:x.promised/100}})),locations=schedule.map(x=>({id:x.venueId,name:x.venue}));
 rows[0].first_date='2027-01-10';rows[0].start_time='15:00:00';const d=demoAt(0),e=d.state.events[0];let s=syncCalendar(d.state,rows,locations);assert.equal(s.events[0].date,'2027-01-10');assert.equal(s.events[0].time,'15:00');
 const active=demoAt(3);s=syncCalendar(active.state,rows,locations);assert.equal(s.events[0].date,e.date);assert.equal(s.events[0].pendingAmendment.date,'2027-01-10');s=go(s,e.id,'live-edit',{enabled:true});s=go(s,e.id,'apply-amendment',{reason:'Updated venue booking'});assert.equal(s.events[0].date,'2027-01-10');
 rows[0].active=false;s=syncCalendar(d.state,rows,locations);assert.throws(()=>requestRegistration(s,{eventId:e.id,name:'Visitor',requestId:'00000000-0000-4000-8000-000000000002'}),/not open/);
});
test('public projection omits permanent IDs, funds, requests and tokens; bracket and tablet render',()=>{
 const d=demoAt(3),e=d.championship.events[0],m=e.matches.find(x=>x.board);const pub=JSON.stringify(publicChampionshipView(d.state));for(const secret of ['nexus:DEMO','tabletHash','requestId','"requests"','"fees"'])assert.ok(!pub.includes(secret),secret);
 const html=scorePanel({players:m.ids.map(id=>({id,name:e.entries.find(x=>x.id===id).name})),score:m.live,board:m.board,match:m.id});assert.match(html,/441/);assert.match(html,/Undo last dart/);
 const b=demoAt(5).championship.events[0];assert.match(graphicBracket(b.matches,new Map(b.entries.map(x=>[x.id,x.name])),true),/<path/);
});
