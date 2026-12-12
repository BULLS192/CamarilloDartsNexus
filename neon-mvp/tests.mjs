import test from 'node:test';import assert from 'node:assert/strict';import {validateWorkspace} from './validation.mjs';
const fresh=()=>({version:1,org:'SCD',mode:'Tournament',events:[],series:{},boards:{},selected:null});
test('empty scoped workspace',()=>assert.equal(validateWorkspace(fresh(),'SCD'),true));
test('deny other organization',()=>assert.equal(validateWorkspace(fresh(),'TDT'),false));
test('deny foreign event',()=>assert.equal(validateWorkspace({...fresh(),events:[{org:'TDT'}]},'SCD'),false));
test('deny cross-org board state',()=>assert.equal(validateWorkspace({...fresh(),boards:{TDT:[1]}},'SCD'),false));
test('deny cross-org series',()=>assert.equal(validateWorkspace({...fresh(),series:{'TDT|Series':1}},'SCD'),false));
test('deny unknown selected event',()=>assert.equal(validateWorkspace({...fresh(),selected:'x'},'SCD'),false));


import {buildBracket,fixtures,settle,ready,champion,validateRules,newGame,addVisit,undoVisit,finalize,entrants,standings,placements} from './engine.mjs';
import {validateTransition} from './validation.mjs';
const rules={game:'01',start:2,in:'open',out:'double',cricket:'standard',best:1};
const mk=(count=4,format='double',org='SCD',mode='Tournament')=>{
 const entries=Array.from({length:count},(_,i)=>({id:'P'+i,name:'Player '+i,members:mode==='League'?Array.from({length:5},(_,j)=>'Member '+i+'-'+j):['Player '+i]}));
 const ids=entries.map(x=>x.id);
 const e={id:'event',org,name:'Test match',mode,format:mode==='League'?'roundrobin':format,rules:{...rules},entries,matches:mode==='League'?fixtures(ids):buildBracket(ids,format),fee:1000,added:0,deduction:0,paid:[]};
 settle(e);return e;
};
const workspace=e=>({...fresh(),org:e.org,mode:e.mode,events:[e],selected:e.id});
const finish=(e,m,winner=0)=>{
 m.game=newGame(e.rules);
 if(winner===1)addVisit(m.game,{total:0,used:3});
 addVisit(m.game,{darts:[{n:1,m:2}]});
 finalize(e,m);
};
function finishAll(e,reset=false){
 let guard=0;while(e.matches.some(m=>ready(e,m))){
  const m=e.matches.find(m=>ready(e,m));
  finish(e,m,reset&&m.stage==='Final'?1:0);
  assert.ok(++guard<=e.matches.length);
 }
 assert.ok(e.matches.every(m=>m.result));
 return guard;
}
test('single and double elimination: all entrant counts 2–128, including byes and grand final resets',()=>{
 for(const format of ['single','double'])for(let n=2;n<=128;n++){
  const e=mk(n,format);const played=finishAll(e,format==='double');
  assert.ok(champion(e));
  assert.equal(played,format==='single'?n-1:2*n-1);
  assert.equal(new Set(placements(e).map(p=>p.id)).size,n);
  assert.equal(validateWorkspace(workspace(e),'SCD'),true,'format '+format+' n='+n);
 }
});
test('double elimination without reset',()=>{
 const e=mk(5);assert.equal(finishAll(e),8);assert.ok(e.matches.find(m=>m.stage==='Reset').result.skip);
 assert.ok(validateWorkspace(workspace(e),'SCD'));
});
test('same scoring engine in Camarillo and SCD',()=>{
 for(const org of ['Camarillo Darts','Space City Darts']){
  const e=mk(4,'single',org);finishAll(e);assert.ok(validateWorkspace(workspace(e),org));
 }
});
test('round robin odd and even team counts',()=>{
 for(let n=2;n<=15;n++){const e=mk(n,'single','SCD','League');assert.equal(finishAll(e),n*(n-1)/2);assert.equal(standings(e).reduce((s,x)=>s+x.played,0),n*(n-1));assert.ok(validateWorkspace(workspace(e),'SCD'));}
});
test('501 total visits, legal double checkout, undo',()=>{
 const g=newGame({...rules,start:501});
 addVisit(g,{total:180,used:3});addVisit(g,{total:0,used:3});
 addVisit(g,{total:180,used:3});addVisit(g,{total:0,used:3});
 addVisit(g,{total:141,used:3});assert.equal(g.winner,0);undoVisit(g);assert.equal(g.winner,null);assert.equal(g.leg.remaining[0],141);
});
test('double-in, master-out, bust, and invalid totals',()=>{
 const g=newGame({...rules,start:101,in:'double',out:'master'});
 assert.throws(()=>addVisit(g,{total:60,used:3}));
 addVisit(g,{darts:[{n:20,m:1},{n:20,m:2},{n:20,m:3}]});assert.equal(g.leg.remaining[0],101);assert.equal(g.history.at(-1).result.bust,true);assert.throws(()=>addVisit(g,{total:179,used:3}));
});

test('Cricket closures and winner',()=>{
 const g=newGame({...rules,game:'cricket',cricket:'noscore'});
 for(const n of [20,19,18,17,16,15,25]){
  if(n===25){addVisit(g,{darts:[{n:25,m:2},{n:25,m:1}]});break;}
  addVisit(g,{darts:[{n,m:3},{n:0,m:0},{n:0,m:0}]});
  addVisit(g,{darts:[{n:0,m:0},{n:0,m:0},{n:0,m:0}]});
 }
 assert.equal(g.winner,0);
});
test('reject fabricated score history and forged winner',()=>{
 const e=mk(4);const m=e.matches.find(m=>ready(e,m));finish(e,m);
 const good=workspace(e);assert.ok(validateWorkspace(good,'SCD'));
 const fake=structuredClone(good);fake.events[0].matches.find(x=>x.id===m.id).game.leg.remaining[0]=99;assert.equal(validateWorkspace(fake,'SCD'),false);
 const wrong=structuredClone(good);const result=wrong.events[0].matches.find(x=>x.id===m.id).result;[result.winner,result.loser]=[result.loser,result.winner];assert.equal(validateWorkspace(wrong,'SCD'),false);
});
test('reject topology and duplicate board assignment',()=>{
 const e=mk(4,'single');const [a,b]=e.matches.filter(m=>ready(e,m));a.board=1;b.board=1;assert.equal(validateWorkspace(workspace(e),'SCD'),false);
 b.board=2;assert.ok(validateWorkspace(workspace(e),'SCD'));b.a.id=a.a.id;assert.equal(validateWorkspace(workspace(e),'SCD'),false);
});
test('reject player scheduled on two active boards across events',()=>{
 const e=mk(4,'single');e.matches.find(m=>ready(e,m)).board=1;
 const other=mk(4,'single');other.id='other';other.matches.find(m=>ready(other,m)).board=2;
 assert.equal(validateWorkspace({...workspace(e),events:[e,other]},'SCD'),false);
});
test('locked rules and confirmed results cannot be overwritten',()=>{
 const e=mk(4);finish(e,e.matches.find(m=>ready(e,m)));const original=workspace(e);const edited=structuredClone(original);
 edited.events[0].rules.start=301;assert.equal(validateTransition(original,edited),false);
 const erased=structuredClone(original);erased.events[0].matches.find(m=>m.game).result=null;assert.equal(validateTransition(original,erased),false);
 assert.equal(validateTransition(original,structuredClone(original)),true);
});

import {payouts} from './engine.mjs';
test('payouts conserve the prize pool including tied positions and rounding',()=>{
 const e=mk(5,'single');e.added=101;e.deduction=19;finishAll(e);
 const p=payouts(e);assert.equal(p.pool,5082);assert.equal(p.awards.reduce((n,a)=>n+a.cents,0)+p.unallocated,p.pool);assert.equal(p.unallocated,0);
 e.paid=[e.entries.find(x=>!p.awards.some(a=>a.id===x.id)).id];assert.equal(validateWorkspace(workspace(e),'SCD'),false);
});

import {matchRules,setScore,startMatch} from './engine.mjs';
import {validateLocations,boardPool,boardKey} from './locations.mjs';
const venue=(id='venue1')=>({id,name:'Test Hall',active:true,address1:'',address2:'',city:'',state:'',postal:'',country:'',contactName:'',phone:'',email:'',website:'',notes:'',boards:[{id:1,label:'Board 1',dartType:'Steel tip',type:'Bristle',model:'',platform:'',enabled:true},{id:2,label:'Board 2',dartType:'Soft tip',type:'Electronic',model:'',platform:'',enabled:true}]});
test('mixed 01 and Cricket sets advance to next game, then clinch without playing unnecessary sets',()=>{
 const e=mk(2,'single');e.matchPlan=[rules,{...rules,game:'cricket',cricket:'noscore'},rules];const m=e.matches[0];
 startMatch(e,m);addVisit(m.game,{darts:[{n:1,m:2}]});assert.equal(finalize(e,m),false);assert.equal(m.game.rules.game,'cricket');assert.deepEqual(setScore(m),[1,0]);assert.equal(m.result,null);assert.ok(validateWorkspace(workspace(e),'SCD'));
 for(const n of [20,19,18,17,16,15,25]){
  if(n===25){addVisit(m.game,{darts:[{n:25,m:2},{n:25,m:1}]});break}
  addVisit(m.game,{darts:[{n,m:3},{n:0,m:0},{n:0,m:0}]});addVisit(m.game,{darts:[{n:0,m:0},{n:0,m:0},{n:0,m:0}]});
 }
 assert.equal(finalize(e,m),true);assert.deepEqual(m.result.sets,[2,0]);assert.ok(champion(e));assert.ok(validateWorkspace(workspace(e),'SCD'));
 const forged=structuredClone(e);forged.matches[0].completedGames[0].legs[0]=99;assert.equal(validateWorkspace(workspace(forged),'SCD'),false);
});
test('three-set decider and immutable completed set',()=>{
 const e=mk(2,'single');e.matchPlan=[rules,rules,rules];const m=e.matches[0];startMatch(e,m);addVisit(m.game,{darts:[{n:1,m:2}]});finalize(e,m);
 const before=structuredClone(workspace(e));
 addVisit(m.game,{total:0,used:3});addVisit(m.game,{darts:[{n:1,m:2}]});assert.equal(finalize(e,m),false);
 addVisit(m.game,{darts:[{n:1,m:2}]});assert.equal(finalize(e,m),true);assert.deepEqual(m.result.sets,[2,1]);assert.ok(validateWorkspace(workspace(e),'SCD'));assert.ok(validateTransition(before,workspace(e)));
 const altered=structuredClone(workspace(e));altered.events[0].matches[0].completedGames[0].legs[0]=7;assert.equal(validateTransition(before,altered),false);
});
test('invalid even-length plan and inconsistent first set rejected',()=>{
 const e=mk(2,'single');e.matchPlan=[rules,rules];assert.equal(validateWorkspace(workspace(e),'SCD'),false);e.matchPlan=[{...rules,start:301}];assert.equal(validateWorkspace(workspace(e),'SCD'),false);
});
test('venue inventory filters dart type and unavailable equipment',()=>{
 const l=venue();const e=mk(2,'single');e.locationId=l.id;e.equipment='Steel tip';const w={...workspace(e),locations:[l]};assert.ok(validateLocations(w.locations));assert.deepEqual(boardPool(w,e).map(b=>b.id),[1]);e.matches[0].board=2;assert.equal(validateWorkspace(w,'SCD'),false);e.matches[0].board=1;assert.ok(validateWorkspace(w,'SCD'));l.boards[0].enabled=false;assert.equal(validateWorkspace(w,'SCD'),false);
});
test('separate locations can use the same board number but not duplicate boards within one location',()=>{
 const a=mk(2,'single'),b=mk(2,'single');b.id='event2';b.entries.forEach(x=>{x.name+=' other';x.members=x.members.map(m=>m+' other')});a.locationId='venue1';b.locationId='venue2';a.equipment=b.equipment='Steel tip';a.matches[0].board=b.matches[0].board=1;
 const w={...workspace(a),events:[a,b],locations:[venue(),venue('venue2')]};assert.notEqual(boardKey(a,1),boardKey(b,1));assert.ok(validateWorkspace(w,'SCD'));b.locationId='venue1';assert.equal(validateWorkspace(w,'SCD'),false);
});
test('active assignment prevents changing location inventory; contact edits remain possible',()=>{
 const e=mk(2,'single');e.locationId='venue1';e.equipment='Steel tip';e.matches[0].board=1;const w={...workspace(e),locations:[venue()]};const n=structuredClone(w);n.locations[0].phone='555-0100';assert.ok(validateTransition(w,n));n.locations[0].boards[0].model='New model';assert.equal(validateTransition(w,n),false);
});
test('invalid contact and duplicate board labels rejected',()=>{
 const l=venue();l.email='bad';assert.equal(validateLocations([l]),false);l.email='';l.boards[1].label=l.boards[0].label;assert.equal(validateLocations([l]),false);
});

import {rosterFromText,selectRegistrations,makeEntries,validateDirector} from './director.mjs';
const draft=(draw='singles')=>({id:'d',name:'Weekly',mode:'Tournament',kind:'weekly',draw,seeding:'seeded',equipment:'Steel tip',format:'single',fee:1000,added:0,deduction:0,matchPlan:[rules],venue:'',date:'',series:'',division:'',locationId:null,registrations:rosterFromText('A\nB\nC\nD\nE\nF',draw,'Tournament'),launchedEventId:null});
test('registration check-in and fee gate, including paid no-shows',()=>{
 const d=draft();assert.throws(()=>selectRegistrations(d));d.registrations.forEach(r=>r.checked=true);assert.throws(()=>selectRegistrations(d));d.registrations.forEach(r=>r.paid=true);assert.equal(selectRegistrations(d).length,6);d.registrations[0].checked=false;assert.throws(()=>selectRegistrations(d));
});
test('blind doubles/triples use each registered player exactly once',()=>{
 for(const draw of ['blind','blind3']){const d=draft(draw);d.registrations.forEach(r=>{r.checked=true;r.paid=true});let n=0;const entries=makeEntries(selectRegistrations(d),draw,'seeded',()=>String(++n),x=>[...x]);assert.equal(entries.length,draw==='blind'?3:2);assert.equal(new Set(entries.flatMap(e=>e.members)).size,6);}
 assert.throws(()=>rosterFromText('A\na','singles','Tournament'));
});
test('launch validates receipt roster and locks recorded registration after draw',()=>{
 const d=draft();d.registrations.forEach(r=>{r.checked=true;r.paid=true});const e=mk(6,'single');const {registrations,launchedEventId,id,...c}=d;Object.assign(e,c,{draftId:d.id});e.entries=makeEntries(selectRegistrations(d),d.draw,d.seeding,(()=>{let n=0;return()=>String(++n)})());e.matches=buildBracket(e.entries.map(x=>x.id),e.format);settle(e);d.launchedEventId=e.id;const w={...workspace(e),drafts:[d],templates:[]};assert.ok(validateWorkspace(w,'SCD'));const altered=structuredClone(w);altered.drafts[0].registrations[0].paid=false;assert.equal(validateWorkspace(altered,'SCD'),false);assert.equal(validateTransition(w,altered),false);
});

import {applyMatchCommand,validateSnapshotMatchChanges,commandVersion} from './match-commands.mjs';
import {isDeepStrictEqual} from 'node:util';
test('independent boards accept commands using per-match version, stale same-match visit rejected',()=>{
 const e=mk(4,'single'),w=workspace(e),[a,b]=e.matches.filter(m=>ready(e,m));
 const cmd=(m,action,expectedVersion,input)=>({eventId:e.id,matchId:m.id,action,expectedVersion,input});
 applyMatchCommand(w,cmd(a,'start',0));applyMatchCommand(w,cmd(b,'start',0));assert.notEqual(a.board,b.board);
 applyMatchCommand(w,cmd(a,'visit',1,{darts:[{n:1,m:2}]}));assert.throws(()=>applyMatchCommand(w,cmd(a,'visit',1,{total:0,used:3})));
 applyMatchCommand(w,cmd(b,'visit',1,{darts:[{n:1,m:2}]}));applyMatchCommand(w,cmd(a,'confirm',2));assert.ok(a.result);assert.ok(validateWorkspace(w,'SCD'));assert.equal(commandVersion(b),2);
});
test('snapshot writes cannot bypass transactional match controls',()=>{
 const e=mk(4,'single'),w=workspace(e);const modified=structuredClone(w);modified.events[0].matches[0].board=1;
 assert.equal(validateSnapshotMatchChanges(w,modified,isDeepStrictEqual),false);
 assert.ok(validateSnapshotMatchChanges(w,structuredClone(w),isDeepStrictEqual));assert.ok(validateSnapshotMatchChanges(null,w,isDeepStrictEqual));assert.equal(validateSnapshotMatchChanges(null,modified,isDeepStrictEqual),false);
});

import {defaultPolicy,validatePolicy,seriesRows as standingsSeries,validateSeriesTransition} from './series.mjs';
test('series points policy validates monotonic bands and real dates',()=>{
 const w=fresh(),p=defaultPolicy(w,'City');assert.ok(validatePolicy(p));p.dates=['2027-02-30'];assert.equal(validatePolicy(p),false);p.dates=['2027-02-28'];assert.ok(validatePolicy(p));p.bands[1].points=999;assert.equal(validatePolicy(p),false);
});
test('championship ranks only completed qualifiers and enforces final eligibility',()=>{
 const e=mk(4,'single');Object.assign(e,{kind:'qualifier',series:'City',draw:'singles'});const w=workspace(e);const p=defaultPolicy(w,'City');p.threshold=70;w.seriesPolicies={'SCD|City':p};assert.equal(standingsSeries(w,'City').length,0);
 finishAll(e);const ranked=standingsSeries(w,'City');assert.equal(ranked.length,4);assert.equal(ranked.filter(r=>r.eligible).length,2);assert.ok(validateWorkspace(w,'SCD'));
 const f=mk(2,'single');Object.assign(f,{id:'final',kind:'series_final',series:'City',draw:'singles'});f.entries.forEach((x,i)=>{x.name=ranked[i].name;x.members=[x.name]});
 const next={...w,events:[e,f]};assert.ok(validateSeriesTransition(w,next,isDeepStrictEqual));f.entries[1].name='Ineligible';assert.equal(validateSeriesTransition(w,next,isDeepStrictEqual),false);
});
test('series rules lock once a qualifier is launched; no second final',()=>{
 const e=mk(2,'single');Object.assign(e,{kind:'qualifier',series:'City',draw:'singles'});const w=workspace(e);w.seriesPolicies={'SCD|City':defaultPolicy(w,'City')};const changed=structuredClone(w);changed.seriesPolicies['SCD|City'].threshold=100;assert.equal(validateSeriesTransition(w,changed,isDeepStrictEqual),false);
});

import {validateLineup,nextThrower,playerStatistics} from './league.mjs';
test('league play-all sheets preserve overall winner even when last set is lost',()=>{
 const e=mk(2,'single','SCD','League');e.matchPlan=[rules,rules,rules];e.leagueSheet={playAll:true,winPoints:3,lineupSizes:[1,2,3]};const m=e.matches[0],w=workspace(e);
 const lineup=[[[0],[0]],[[0,1],[0,1]],[[0,1,2],[0,1,2]]];assert.ok(validateLineup(e,m,lineup));assert.equal(validateLineup(e,m,[[[0],[0]],[[0,0],[0,1]],[[0,1,2],[0,1,2]]]),false);
 const op=(action,input)=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});
 assert.throws(()=>op('start'));op('start',{lineup});
 op('visit',{darts:[{n:1,m:2}]});op('confirm');op('visit',{darts:[{n:1,m:2}]});op('confirm');assert.equal(m.result,null);
 op('visit',{total:0,used:3});op('visit',{darts:[{n:1,m:2}]});op('confirm');assert.deepEqual(m.result.sets,[2,1]);assert.equal(m.result.winner,entrants(e,m)[0]);assert.equal(standings(e)[0].points,3);assert.ok(validateWorkspace(w,'SCD'));assert.ok(playerStatistics(e,m).some(p=>p.darts01>0));
});
test('thrower rotates deterministically with recorded visits',()=>{
 const e=mk(2,'single','SCD','League');e.matchPlan=[{...rules,start:301}];e.rules=e.matchPlan[0];e.leagueSheet={playAll:true,winPoints:2,lineupSizes:[2]};const m=e.matches[0],w=workspace(e);
 const op=(action,input)=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});
 op('start',{lineup:[[[0,1],[0,1]]]});const first=nextThrower(e,m,0);op('visit',{total:60,used:3});op('visit',{total:0,used:3});assert.notEqual(nextThrower(e,m,0),first);op('visit',{total:60,used:3});assert.equal(playerStatistics(e,m).filter(x=>x.side===0).length,2);assert.ok(validateWorkspace(w,'SCD'));
});

import {validMajorGroup,validMajorChild,validateMajorEvents,validateMajorTransition,majorSummary} from './major.mjs';
test('major event scopes child tournaments, dates and location',()=>{
 const e=mk(4,'single'),w=workspace(e),g={id:'blue',name:'Bluebonnet test',startDate:'2027-04-01',endDate:'2027-04-30',locationId:null,notes:''};
 w.majorEvents=[g];Object.assign(e,{kind:'major',majorId:g.id,date:'2027-04-15'});
 assert.ok(validMajorGroup(g,w));assert.ok(validMajorChild(e,w));assert.ok(validateMajorEvents(w));assert.ok(validateWorkspace(w,'SCD'));
 e.date='2027-05-01';assert.equal(validateMajorEvents(w),false);e.date='2027-04-15';
 e.majorId='foreign';assert.equal(validateMajorEvents(w),false);e.majorId=g.id;
 const n=structuredClone(w);n.majorEvents[0].name='Other';assert.equal(validateMajorTransition(w,n,isDeepStrictEqual),false);
 finishAll(e);const q=majorSummary(w,g.id);assert.equal(q.children.length,1);assert.equal(q.completed,3);assert.equal(q.entries,4);
});

test('directory references survive blind draws and reject changed player reference at launch',()=>{
 const d=draft('blind');d.registrations.forEach((r,i)=>{r.checked=true;r.paid=true;r.playerRef='legacy:P'+i});const e=mk(3,'single');const {registrations,launchedEventId,id,...c}=d;Object.assign(e,c,{draftId:d.id});let n=0;e.entries=makeEntries(selectRegistrations(d),d.draw,d.seeding,()=>String(++n),x=>[...x]);e.matches=buildBracket(e.entries.map(x=>x.id),e.format);settle(e);d.launchedEventId=e.id;const w={...workspace(e),drafts:[d],templates:[]};assert.ok(validateWorkspace(w,'SCD'));const wrong=structuredClone(w);wrong.events[0].entries[0].memberRefs[0]='legacy:other';assert.equal(validateWorkspace(wrong,'SCD'),false);
});

import {accessPolicy,canManageMode,projectWorkspace,mergeWorkspace,viewerEvent} from './access.mjs';
test('roles restrict director scope and deny viewer writes',()=>{
 assert.equal(accessPolicy(['owner']).manager,true);assert.equal(accessPolicy(['admin']).manager,true);
 const d=accessPolicy(['tournament_director']);assert.equal(canManageMode(d,'Tournament'),true);assert.equal(canManageMode(d,'League'),false);
 for(const role of ['captain','player','member'])assert.equal(accessPolicy([role]).readOnly,true);
 const a=mk(2,'single'),b=mk(2,'single','SCD','League');b.id='league';
 const w={...workspace(a),events:[a,b],locations:[{...venue(),contactName:'private contact',email:'private@example.invalid',phone:'private',notes:'private'}],drafts:[],templates:[]};
 const visible=projectWorkspace(w,'SCD',d);assert.equal(visible.events.length,1);assert.equal(visible.locations[0].email,'');assert.throws(()=>mergeWorkspace(w,{...visible,events:[a,b]},'SCD',d,isDeepStrictEqual));assert.throws(()=>mergeWorkspace(w,{...visible,locations:[]},'SCD',d,isDeepStrictEqual));const merged=mergeWorkspace(w,visible,'SCD',d,isDeepStrictEqual);assert.equal(merged.events.length,2);assert.equal(merged.locations[0].email,'private@example.invalid');
 assert.throws(()=>mergeWorkspace(w,w,'SCD',accessPolicy(['player']),isDeepStrictEqual));
});
test('viewer projection excludes registration, payments, contact details and raw history',()=>{
 const e=mk(2,'single');finishAll(e);const w={...workspace(e),drafts:[{secret:'registration'}],locations:[{email:'private'}]};const v=projectWorkspace(w,'SCD',accessPolicy(['member']));assert.equal(v.drafts,undefined);assert.equal(v.locations,undefined);assert.equal(v.events[0].fee,undefined);assert.equal(v.events[0].matches[0].game,undefined);assert.ok(v.events[0].matches[0].result);assert.equal(viewerEvent(e).paid,undefined);
});

import {majorSchedule,validStartTime} from './major.mjs';
test('major schedule combines drafts and launched events in venue-local order without duplicate registrations',()=>{
 const e=mk(2,'single');Object.assign(e,{kind:'major',majorId:'blue',date:'2027-04-09',startTime:'11:00',draftId:'locked'});
 const open={...draft('singles'),id:'open',majorId:'blue',date:'2027-04-09',startTime:'11:00',registrations:[{members:['Player 0'],checked:true}]};
 const w={...workspace(e),drafts:[open,{...open,id:'locked',launchedEventId:e.id},{...open,id:'early',startTime:'09:00'},{...open,id:'other',majorId:'elsewhere'}]};
 const s=majorSchedule(w,'blue');assert.equal(s.rows.length,3);assert.equal(s.rows[0].id,'early');assert.equal(s.warnings.length,1);assert.equal(s.warnings[0].count,1);
});
test('venue-local start time is optional, validated and immutable after launch',()=>{
 assert.ok(validStartTime(undefined));assert.ok(validStartTime('23:59'));assert.ok(!validStartTime('24:00'));assert.ok(!validStartTime('9:00'));
 const e=mk(2,'single');e.startTime='10:00';const w=workspace(e);assert.ok(validateWorkspace(w,'SCD'));const n=structuredClone(w);n.events[0].startTime='10:01';assert.equal(validateTransition(w,n),false);n.events[0].startTime='24:00';assert.equal(validateWorkspace(n,'SCD'),false);
});

import {authRoute,authCookies,firstPartyCookie,proxyAuth} from './auth-proxy.mjs';
test('first-party auth proxy allows only expected methods and Neon cookies',()=>{
 assert.ok(authRoute('sign-in/email','POST'));assert.ok(authRoute('token','GET'));assert.ok(!authRoute('admin/list-users','GET'));assert.ok(!authRoute('sign-out','GET'));
 assert.equal(authCookies('other=private; __Secure-neon-auth.session_token=opaque; appSecret=private'),'__Secure-neon-auth.session_token=opaque');
 assert.equal(firstPartyCookie('__Secure-neon-auth.session_token=opaque; Domain=neon.example; Path=/old; Partitioned; SameSite=None; Max-Age=3600'),'__Secure-neon-auth.session_token=opaque; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax');
 assert.equal(firstPartyCookie('unrelated=abc'),null);
});
test('auth proxy rejects foreign origins and forwards sign-in to fixed upstream',async()=>{
 const origin='https://nexus.omnidite.com',headers={host:'nexus.omnidite.com',origin,'content-type':'application/json',cookie:'other=private'};
 const req={url:'/api/auth/sign-in/email',method:'POST',headers,async *[Symbol.asyncIterator](){yield Buffer.from('{"email":"test@example.invalid","password":"synthetic-test"}')}};
 const received={};const res={setHeader(k,v){received[k]=v},writeHead(s){received.status=s},end(b){received.body=b}};
 const fetcher=async(url,opts)=>{assert.equal(url.href,'https://auth.example.invalid/auth/sign-in/email');assert.equal(opts.headers.origin,origin);assert.equal(opts.headers.cookie,undefined);return new Response('{"user":{"id":"test"}}',{status:200,headers:{'Set-Cookie':'__Secure-neon-auth.session_token=fake; Path=/; Secure; HttpOnly; SameSite=None; Partitioned'}})};
 await assert.rejects(proxyAuth({...req,headers:{...headers,origin:'https://foreign.example'}},res,{baseUrl:'https://auth.example.invalid/auth',publicOrigin:origin,fetcher}),e=>e.status===403);
 await proxyAuth(req,res,{baseUrl:'https://auth.example.invalid/auth',publicOrigin:origin,fetcher});
 assert.equal(received.status,200);assert.deepEqual(received['Set-Cookie'],['__Secure-neon-auth.session_token=fake; Path=/; Secure; HttpOnly; SameSite=Lax']);assert.equal(received['Cache-Control'],'no-store');
});

import {canBust,recordWalkover} from './engine.mjs';
test('explicit total-entry bust preserves score, counts actual darts and is undoable',()=>{
 const g=newGame({...rules,start:40});
 assert.ok(canBust(40,1,'double'));assert.ok(!canBust(501,3,'double'));
 const before=structuredClone(g);addVisit(g,{bust:true,used:1});assert.equal(g.leg.remaining[0],40);assert.equal(g.leg.darts[0],1);assert.equal(g.leg.turn,1);assert.equal(g.history[0].result.scored,0);undoVisit(g);assert.deepEqual(g,before);
 assert.throws(()=>addVisit(newGame({...rules,start:501}),{bust:true,used:3}));assert.throws(()=>addVisit(g,{bust:true,total:40,used:1}));
});
test('walkover advances the bracket without synthetic game or score history',()=>{
 for(const format of ['single','double']){
 const e=mk(5,format),m=e.matches.find(m=>ready(e,m)),winner=entrants(e,m)[1];
 const w=workspace(e);const old=structuredClone(w);
 applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'walkover',input:{winner,reason:'no_show'}});
 assert.equal(m.result.winner,winner);assert.equal(m.result.walkover,'no_show');assert.equal(m.game,null);assert.ok(validateWorkspace(w,'SCD'));
 assert.equal(validateSnapshotMatchChanges(old,w,(a,b)=>JSON.stringify(a)===JSON.stringify(b)),false);
 assert.throws(()=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'walkover',input:{winner,reason:'no_show'}}));
 finishAll(e);assert.ok(champion(e));assert.ok(validateWorkspace(w,'SCD'));assert.equal(new Set(placements(e).map(p=>p.id)).size,5);
 }
});
test('walkover disallows started games and unknown entrants',()=>{
 const e=mk(4,'single'),m=e.matches.find(m=>ready(e,m));
 assert.throws(()=>recordWalkover(e,m,'unknown','no_show'));m.game=newGame(e.rules);assert.throws(()=>recordWalkover(e,m,entrants(e,m)[0],'conceded'));
});
test('mixed bracket winners across seeded fields preserve elimination and placement invariants',()=>{
 let rng=123456;const next=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng>>>31};
 for(const format of ['single','double'])for(const n of [3,6,7,9,13,16,23,32,48,64,97,128]){
 const e=mk(n,format);let played=0;while(e.matches.some(m=>ready(e,m))){const m=e.matches.find(m=>ready(e,m));finish(e,m,next());assert.ok(++played<=2*n);}
 assert.ok(champion(e));assert.equal(new Set(placements(e).map(p=>p.id)).size,n);assert.ok(validateWorkspace(workspace(e),'SCD'));
 }
});

import {competitionProfiles,sourceEvidence} from './profiles.mjs';
import {finalReadiness} from './series.mjs';
import {fixtureDate} from './league.mjs';
import {updateDraftSchedule,validDate} from './director.mjs';
test('confirmed profiles aggregate linked refs, isolate guests and exclude walkovers',()=>{
 const a=mk(4,'single');a.entries[0].memberRefs=['nexus:123'];finishAll(a);
 const b=structuredClone(a);b.id='event2';
 const w={...workspace(a),events:[a,b]};const rows=competitionProfiles(w);
 assert.equal(rows.find(r=>r.ref==='nexus:123').events,2);
 assert.equal(rows.filter(r=>r.name==='Player 1').length,2);
 const c=mk(2,'single');c.id='walk';recordWalkover(c,c.matches[0],c.entries[0].id,'no_show');
 assert.deepEqual(competitionProfiles(workspace(c)),[]);
 assert.equal(sourceEvidence({bullshooter_ppd:'22.4',edc_mpr:'2.6',toc_ppd:null}).length,2);
});
test('championship final requires completed qualifiers on every scheduled date',()=>{
 const e=mk(4,'single');Object.assign(e,{kind:'qualifier',series:'City',draw:'singles',date:'2027-01-01'});
 const w=workspace(e),p=defaultPolicy(w,'City');p.threshold=50;p.dates=['2027-01-01','2027-02-01'];w.seriesPolicies={'SCD|City':p};
 assert.equal(finalReadiness(w,'City').ready,false);finishAll(e);assert.deepEqual(finalReadiness(w,'City').missingDates,['2027-02-01']);
 const e2=structuredClone(e);e2.id='q2';e2.date='2027-02-01';w.events.push(e2);assert.ok(finalReadiness(w,'City').ready);
});
test('league fixture dates cross month and year in UTC, not browser timezone',()=>{
 const e=mk(4,'single','SCD','League');e.date='2026-12-29';e.leagueSheet={roundIntervalDays:7};
 assert.equal(fixtureDate(e,{round:2}),'2027-01-05');assert.equal(fixtureDate({...e,date:''},{round:2}),null);
});
test('draft schedule edits are date-validated and locked after launch',()=>{
 const d=draft();assert.equal(validDate('2027-02-30'),false);
 assert.equal(updateDraftSchedule(d,'2027-02-28','18:30',null,'').date,'2027-02-28');
 assert.throws(()=>updateDraftSchedule({...d,launchedEventId:'x'},'2027-02-28','18:30',null,''));
});

test('password recovery is limited to exact OTP POST routes',()=>{
 assert.ok(authRoute('email-otp/request-password-reset','POST'));assert.ok(authRoute('email-otp/reset-password','POST'));
 assert.ok(!authRoute('email-otp/reset-password','GET'));assert.ok(!authRoute('admin/set-user-password','POST'));
});
test('simulated full competition command lifecycle survives serialization and rejects stale devices',()=>{
 const e=mk(6,'double'),w=workspace(e);let commands=0;
 while(e.matches.some(m=>ready(e,m))){
  const m=e.matches.find(m=>ready(e,m));
  const exec=(action,input,expectedVersion=commandVersion(m))=>{const result=applyMatchCommand(w,{eventId:e.id,matchId:m.id,action,input,expectedVersion});commands++;assert.ok(validateWorkspace(JSON.parse(JSON.stringify(w)),'SCD'));return result;};
  exec('start');const stale=commandVersion(m);exec('visit',{darts:[{n:1,m:2}]});
  assert.throws(()=>exec('visit',{total:0,used:3},stale));exec('confirm');
 }
 assert.ok(champion(e));assert.ok(commands>=30);assert.equal(new Set(placements(e).map(p=>p.id)).size,6);
});

import {authorizedProfiles,evidenceSummary} from './profiles.mjs';
test('cross-organization profiles aggregate only canonical NEXUS IDs, never guests or legacy aliases',()=>{
 const a=mk(4,'single','Camarillo Darts'),b=mk(4,'single','Space City Darts');
 for(const e of [a,b]){e.entries[0].memberRefs=['nexus:ABC'];e.entries[1].memberRefs=['legacy:P1'];while(e.matches.some(m=>ready(e,m))){const m=e.matches.find(m=>ready(e,m));startMatch(e,m);addVisit(m.game,{total:0,used:3});addVisit(m.game,{total:0,used:3});addVisit(m.game,{darts:[{n:1,m:2}]});finalize(e,m);}}
 const rows=authorizedProfiles([{org:a.org,state:workspace(a)},{org:b.org,state:workspace(b)}]);
 assert.equal(rows.find(x=>x.ref==='nexus:ABC').organizations.length,2);
 assert.equal(rows.filter(x=>x.ref==='legacy:P1').length,2);assert.equal(rows.filter(x=>x.name==='Player 2').length,2);
});
test('external evidence never fills missing metrics or overwrites a legacy rating',()=>{
 const p={bullshooter_ppd:'30',edc_ppd:'32',toc_ppd:'60',bullshooter_mpr:'3.1',edc_mpr:null,toc_mpr:'invalid',combined:99};
 const q=evidenceSummary(p);assert.equal(q.ppd.estimate,32);assert.equal(q.ppd.max,60);assert.equal(q.mpr.count,1);assert.equal(p.combined,99);
 assert.equal(evidenceSummary({}).ppd.estimate,null);
});

import {equipmentOptions,equipmentValue,customChoice} from './equipment.mjs';
import {fixtureSchedule,validateFixtureOverrides,setFixtureSchedule} from './league.mjs';
test('equipment dropdowns preserve legacy values, custom values and optional manufacturer',()=>{
 assert.ok(equipmentOptions('type','Bristle').includes('Bristle'));
 assert.ok(equipmentOptions('model','G3').includes('G3'));
 assert.ok(equipmentOptions('platform','BullShooter').includes('BullShooter'));
 assert.equal(equipmentValue(customChoice,' Custom cabinet ',100,true),'Custom cabinet');
 assert.throws(()=>equipmentValue(customChoice,'',100,true));
 const l=venue();l.boards[0].manufacturer='Arachnid';assert.ok(validateLocations([l]));
 l.boards[0].manufacturer=123;assert.equal(validateLocations([l]),false);
});
test('league fixture override can be edited before play and is locked after board assignment',()=>{
 const e=mk(4,'single','SCD','League');e.date='2027-01-01';e.leagueSheet={playAll:false,winPoints:2,lineupSizes:[1],roundIntervalDays:7};
 const m=e.matches[0],w=workspace(e);assert.ok(validateWorkspace(w,'SCD'));
 setFixtureSchedule(e,m,'2027-01-15','19:30');assert.deepEqual(fixtureSchedule(e,m),{date:'2027-01-15',startTime:'19:30'});assert.ok(validateWorkspace(w,'SCD'));
 assert.throws(()=>setFixtureSchedule(e,m,'2027-02-30','19:30'));assert.throws(()=>setFixtureSchedule(e,m,'2027-01-15','25:00'));
 m.board=1;assert.throws(()=>setFixtureSchedule(e,m,'2027-01-20',''));
 const changed=structuredClone(w);changed.events[0].fixtureOverrides[m.id].date='2027-01-20';assert.equal(validateTransition(w,changed),false);
 const bad=structuredClone(e);bad.fixtureOverrides.UNKNOWN={date:'2027-01-15',startTime:''};assert.equal(validateFixtureOverrides(bad),false);
});

import {runSandbox} from './sandbox.mjs';
test('isolated synthetic sandbox scenarios pass deterministically without production state',()=>{
 const results=runSandbox();assert.equal(results.length,5);for(const r of results)assert.ok(r.passed,r.name+': '+r.detail);
 assert.deepEqual(runSandbox(),results);
});

import {normalizeMigratedLocation,mergeLegacyLocations,withGlobalLocations,validateGlobalChange,sharedBoardKeys} from './global-locations.mjs';
test('shared location migration preserves IDs, contacts, board counts and legacy equipment',()=>{
 const l=venue();l.boards[0].model='Arachnid Galaxy 3 (G3)';l.contactName='Synthetic contact';
 const [n]=mergeLegacyLocations([{locations:[l]}],isDeepStrictEqual);
 assert.equal(n.id,l.id);assert.equal(n.contactName,l.contactName);assert.equal(n.boards.length,l.boards.length);
 assert.equal(n.boards[0].model,'Galaxy 3 (G3)');assert.equal(n.boards[0].manufacturer,'Arachnid');assert.equal(l.boards[0].model,'Arachnid Galaxy 3 (G3)');
 const w=withGlobalLocations(null,'Space City Darts',[n]);assert.equal(w.org,'Space City Darts');assert.equal(w.locations[0].id,l.id);assert.ok(validateWorkspace(w,'Space City Darts'));
 const director=projectWorkspace(w,w.org,accessPolicy(['league_director']));assert.equal(director.locations[0].contactName,'');
 assert.throws(()=>mergeLegacyLocations([{locations:[l]},{locations:[{...l,name:'Conflict'}]}],isDeepStrictEqual));
});
test('cross-organization physical board reservation prevents duplicate assignment but temporary pools stay separate',()=>{
 const l=venue(),e=mk(2,'single'),w={...workspace(e),locations:[l]};e.locationId=l.id;e.equipment='Steel tip';
 const m=e.matches[0],other=[{locationId:l.id,board:1}];
 assert.equal(sharedBoardKeys(other).length,1);
 assert.throws(()=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'assign'},other),/No compatible board/);
 e.locationId=null;applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'assign'},other);assert.equal(m.board,1);
 const renamed={...l,name:'New name'},changed=structuredClone(l);changed.boards[0].enabled=false;
 assert.ok(validateGlobalChange([l],[renamed],other,isDeepStrictEqual));
 assert.equal(validateGlobalChange([l],[changed],other,isDeepStrictEqual),false);
 assert.equal(validateGlobalChange([l],[],[],isDeepStrictEqual),false);
});

import {US_STATES,stateCode,usCountry,phoneDigits,formatPhone,phoneParts,validateUSLocation,formatPhoneInput} from './us-address.mjs';
test('US-only location controls include all 50 states and preserve US phone identity',()=>{
 assert.equal(US_STATES.length,50);assert.equal(new Set(US_STATES.map(x=>x[0])).size,50);
 assert.equal(stateCode('Texas'),'TX');assert.equal(stateCode(' tx '),'TX');assert.equal(stateCode('Ontario'),'');
 assert.ok(usCountry('US'));assert.ok(!usCountry('CA'));
 assert.equal(phoneDigits('+1 (832) 555-0123'),'8325550123');
 assert.equal(phoneDigits('8325550123'),'8325550123');assert.equal(phoneDigits('832-555-0123 ext 4'),null);
 assert.equal(formatPhone('8325550123'),'(832) 555-0123');assert.deepEqual(phoneParts('8325550123'),['832','5550123']);
 const l={...venue(),country:'USA',state:'TX',postal:'77084',phone:'8325550123'};assert.ok(validateUSLocation(l));
 assert.ok(validateUSLocation({...l,phone:'',postal:''}));assert.equal(validateUSLocation({...l,country:'Canada'}),false);
 assert.equal(validateUSLocation({...l,state:'ON'}),false);assert.equal(validateUSLocation({...l,postal:'ABCDE'}),false);
 assert.equal(validateGlobalChange([],[l],[],isDeepStrictEqual),true);assert.equal(validateGlobalChange([],[{...l,country:'Canada'}],[],isDeepStrictEqual),false);
});

import {validateHandicaps} from './league.mjs';
test('manual league handicaps apply to each leg, lock on start and do not inflate PPD',()=>{
 const e=mk(2,'single','SCD','League');e.rules={...rules,start:301,best:3};e.matchPlan=[e.rules];e.leagueSheet={playAll:false,winPoints:3,lineupSizes:[1],handicapMode:'manual_start'};
 const w=workspace(e),m=e.matches[0],lineup=[[[0],[0]]],handicaps=[[101,301]];
 const op=(action,input)=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});
 assert.ok(validateHandicaps(e,handicaps));assert.throws(()=>op('start',{lineup,handicaps:[[302,301]]}));assert.equal(m.board,undefined);
 op('start',{lineup,handicaps});assert.deepEqual(m.game.leg.remaining,[101,301]);assert.throws(()=>op('start',{lineup,handicaps:[[201,301]]}));
 op('visit',{total:101,used:3});assert.deepEqual(m.game.leg.remaining,[101,301]);assert.equal(m.game.leg.turn,1);
 op('visit',{total:0,used:3});op('visit',{total:101,used:3});op('confirm');
 assert.ok(validateWorkspace(w,'SCD'));assert.equal(playerStatistics(e,m).find(p=>p.side===0).ppd,202/6);
 const forged=structuredClone(w);forged.events[0].matches[0].handicaps=[[201,301]];assert.equal(validateWorkspace(forged,'SCD'),false);
 const snap=structuredClone(w);snap.events[0].matches[0].handicaps=[[301,301]];assert.equal(validateSnapshotMatchChanges(w,snap,isDeepStrictEqual),false);
});
test('handicap values apply to each set and cricket cannot receive a starting-score adjustment',()=>{
 const e=mk(2,'single','SCD','League');e.rules={...rules,start:301};e.matchPlan=[e.rules,{...rules,game:'cricket'},e.rules];e.leagueSheet={playAll:true,winPoints:2,lineupSizes:[1,1,1],handicapMode:'manual_start'};
 assert.ok(validateHandicaps(e,[[101,301],null,[201,301]]));assert.equal(validateHandicaps(e,[[101,301],[1,1],[201,301]]),false);
});

import {makePlayoffDraft,playoffTeams,validatePlayoffs} from './playoffs.mjs';
test('postseason qualification is derived from completed standings, with immutable roster and source',()=>{
 const s=mk(4,'single','SCD','League'),w=workspace(s);s.name='Spring League';s.equipment='Steel tip';s.leagueSheet={playAll:false,winPoints:2,lineupSizes:[1],handicapMode:'manual_start'};s.matchPlan=[s.rules];
 let n=0;const uid=()=>String(++n);
 assert.throws(()=>makePlayoffDraft(w,s,4,'single',uid));
 for(const m of s.matches){const op=(action,input)=>applyMatchCommand(w,{eventId:s.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});op('start',{lineup:[[[0],[0]]],handicaps:[[2,2]]});op('visit',{darts:[{n:1,m:2}]});op('confirm');}
 const d=makePlayoffDraft(w,s,4,'double',uid);w.drafts=[d];assert.ok(validatePlayoffs(w));assert.ok(validateWorkspace(w,'SCD'));assert.throws(()=>makePlayoffDraft(w,s,4,'double',uid));
 d.registrations.forEach(r=>r.checked=true);const entries=makeEntries(selectRegistrations(d),d.draw,d.seeding,uid);const {registrations,launchedEventId,id,...c}=d;
 const e={...c,id:'playoff',draftId:id,org:'SCD',rules:d.matchPlan[0],entries,paid:[],matches:buildBracket(entries.map(x=>x.id),d.format)};settle(e);d.launchedEventId=e.id;w.events.push(e);assert.ok(validateWorkspace(w,'SCD'));
 const m=e.matches.find(m=>ready(e,m));applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'start',input:{lineup:[[[0],[0]]],handicaps:[[2,2]]}});assert.ok(validateWorkspace(w,'SCD'));
 const bad=structuredClone(w);bad.drafts[0].registrations[0].members[0]='Substitute';assert.equal(validateWorkspace(bad,'SCD'),false);
});

test('single US phone input formats typed and pasted numbers without losing digits',()=>{
 assert.equal(formatPhoneInput('832'),'832');assert.equal(formatPhoneInput('8325'),'(832) 5');
 assert.equal(formatPhoneInput('8325550'),'(832) 555-0');
 assert.equal(formatPhoneInput('8325550123'),'(832) 555-0123');
 assert.equal(formatPhoneInput('+1 (832) 555-0123'),'(832) 555-0123');
 assert.equal(formatPhoneInput('83255501234'),'83255501234');
 assert.equal(phoneDigits(formatPhoneInput('83255501234')),null);
 assert.equal(formatPhoneInput(''),'');
});

import {withdrawEntry} from './engine.mjs';
test('tournament withdrawal eliminates an entry from both lives without fabricated scores',()=>{
 for(const format of ['single','double'])for(const n of [2,3,4,5,8,16,32]){
 const e=mk(n,format),w=workspace(e),m=e.matches.find(m=>ready(e,m)),id=entrants(e,m)[0];
 applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'withdraw_entry',input:{entryId:id}});
 assert.equal(m.result.walkover,'event_withdrawal');assert.equal(m.result.loser,id);assert.equal(m.game,null);assert.ok(validateWorkspace(w,'SCD'));
 while(e.matches.some(x=>ready(e,x))){const x=e.matches.find(x=>ready(e,x));assert.ok(!entrants(e,x).includes(id));finish(e,x);}
 assert.ok(champion(e));assert.notEqual(champion(e),id);assert.equal(new Set(placements(e).map(p=>p.id)).size,n);assert.ok(validateWorkspace(w,'SCD'));
 }
});
test('withdrawal in grand final does not require withdrawn entry to play reset',()=>{
 const e=mk(4,'double');while(e.matches.some(m=>m.stage!=='Final'&&m.stage!=='Reset'&&ready(e,m)))finish(e,e.matches.find(m=>m.stage!=='Final'&&m.stage!=='Reset'&&ready(e,m)));
 const m=e.matches.find(x=>x.stage==='Final'),ids=entrants(e,m);withdrawEntry(e,m,ids[0]);
 assert.equal(champion(e),ids[1]);assert.ok(e.matches.every(x=>x.result));assert.ok(validateWorkspace(workspace(e),'SCD'));
});
test('withdrawal is rejected after play starts and cannot be forged through snapshots',()=>{
 const e=mk(4,'double'),w=workspace(e),m=e.matches.find(m=>ready(e,m)),id=entrants(e,m)[0],before=structuredClone(w);
 assert.throws(()=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:0,action:'walkover',input:{winner:entrants(e,m)[1],reason:'event_withdrawal'}}));
 withdrawEntry(e,m,id);assert.equal(validateSnapshotMatchChanges(before,w,isDeepStrictEqual),false);
 const other=e.matches.find(x=>ready(e,x));startMatch(e,other);assert.throws(()=>withdrawEntry(e,other,entrants(e,other)[0]));
});

import {validTocLinkInput,mergeTocEvidence} from './toc-links.mjs';
test('TOC manual reconciliation requires exact IDs and explicit confirmation, preserves legacy metrics',()=>{
 assert.ok(validTocLinkInput({playerId:'P1',tocId:'T1',confirmed:true}));assert.equal(validTocLinkInput({playerId:'P1',tocId:'T1',confirmed:false}),false);
 const rows=[{player_id:'P1',toc_ppd:20,edc_ppd:21},{player_id:'P2',toc_ppd:null},{player_id:'P3',toc_ppd:17}];
 const out=mergeTocEvidence(rows,[{player_id:'P1',toc_id:'T1',source:'legacy_confirmed',ppd:25},{player_id:'P2',toc_id:'T2',source:'manual_confirmed',ppd:23,mpr:2.3}]);
 assert.equal(out[0].toc_ppd,20);assert.equal(out[0].edc_ppd,21);assert.equal(out[1].toc_ppd,23);assert.equal(out[2].toc_id,undefined);assert.equal(rows[1].toc_ppd,null);
});

import {bracketLayout,bracketStatus} from './bracket-layout.mjs';
test('visual bracket layout preserves every node and all dependency feeds, including reset and byes',()=>{
 for(const format of ['single','double'])for(const n of [2,3,5,8,16,32,64,128]){
 const e=mk(n,format),before=structuredClone(e),groups=bracketLayout(e.matches),nodes=groups.flatMap(g=>g.nodes),links=groups.flatMap(g=>[...g.edges,...g.external]);
 assert.equal(nodes.length,e.matches.length);assert.equal(new Set(nodes.map(x=>x.id)).size,nodes.length);
 for(const m of e.matches)for(const s of [m.a,m.b])if(s&&s.kind!=='entry')assert.ok(links.some(x=>x.from===s.id&&x.to===m.id&&x.kind===s.kind));
 for(const g of groups)for(const a of g.nodes){assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=g.width&&a.y+a.h<=g.height);for(const b of g.nodes)if(a.id!==b.id)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);}
 assert.deepEqual(e,before);assert.ok(e.matches.some(m=>bracketStatus(e,m,ready)==='ready'));
 }
});

import {playerMatchLog,calendarRows,recurringDrafts} from './analytics.mjs';
test('active concessions preserve visits and exclude incomplete scores from confirmed player history',()=>{
 const e=mk(4,'double'),w=workspace(e),m=e.matches.find(x=>ready(e,x));e.rules={...rules,start:301};const op=(action,input)=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});op('start');op('visit',{total:60,used:3});const history=structuredClone(m.game.history),loser=entrants(e,m)[0];op('concede_active',{entryId:loser,reason:'event_withdrawal'});assert.deepEqual(m.game.history,history);assert.equal(m.board,undefined);assert.ok(validateWorkspace(w,'SCD'));assert.deepEqual(competitionProfiles(w),[]);assert.deepEqual(playerMatchLog(w,'guest:'+e.id+':'+loser+':0'),[]);const bad=structuredClone(w);bad.events[0].matches.find(x=>x.id===m.id).game.history[0].input.total=100;assert.equal(validateWorkspace(bad,'SCD'),false);
});
test('player match history derives actual results and preserves event-local guest identities',()=>{const e=mk(2,'single');finishAll(e);const w=workspace(e),p=competitionProfiles(w)[0],rows=playerMatchLog(w,p.key);assert.equal(rows.length,1);assert.equal(rows[0].ppd,p.ppd);assert.equal(rows[0].won,true);assert.deepEqual(playerMatchLog(w,'missing'),[]);});
test('recurring drafts skip existing dates and calendar omits launched registration duplicates',()=>{const w=fresh(),c={name:'Weekly',mode:'Tournament',kind:'weekly',draw:'singles',seeding:'seeded',format:'single',equipment:'Steel tip',fee:0,added:0,deduction:0,matchPlan:[rules],venue:'',date:'',startTime:'19:00',series:'',division:'',locationId:null};let n=0;const t={config:c},uid=()=>String(++n);w.drafts=recurringDrafts(w,t,'2027-01-01',3,7,uid);assert.deepEqual(w.drafts.map(d=>d.date),['2027-01-01','2027-01-08','2027-01-15']);assert.equal(recurringDrafts(w,t,'2027-01-01',3,7,uid).length,0);assert.equal(calendarRows(w).length,3);w.drafts[0].launchedEventId='x';assert.equal(calendarRows(w).length,2);assert.throws(()=>recurringDrafts(w,t,'2027-02-30',3,7,uid));});

import {makeBackup,inspectBackup} from './backup.mjs';
import {normalizeDelegation,mayDelegate} from './permissions.mjs';
test('verified backup restores in isolation, rejects changed content and cross-org imports',()=>{
 const e=mk(4,'double');finishAll(e);const state=workspace(e),org={id:'SCD-id',name:'SCD'};
 const b=makeBackup(org,5,1,state,'2026-12-10T03:00:00Z'),roundtrip=JSON.parse(JSON.stringify(b));assert.equal(inspectBackup(roundtrip,org).confirmedMatches,6);assert.deepEqual(roundtrip.state,state);assert.notEqual(roundtrip.state,state);
 const corrupted=structuredClone(roundtrip);corrupted.state.events[0].name='tampered';assert.throws(()=>inspectBackup(corrupted,org),/checksum/);assert.throws(()=>inspectBackup(b,{id:'CD-id',name:'Camarillo Darts'}),/organization/);
 const forged=structuredClone(state);forged.events[0].matches[0].result.winner='unknown';assert.throws(()=>inspectBackup(makeBackup(org,5,1,forged),org),/integrity/);
});
test('role delegation is owner-only, protects self and admin/owner roles and refuses invalid roles',()=>{
 const actor={personId:'A',access:accessPolicy(['owner'])},member={person_id:'B',status:'active',base_roles:['player']};assert.ok(mayDelegate(actor,member));assert.equal(mayDelegate({...actor,access:accessPolicy(['admin'])},member),false);assert.equal(mayDelegate(actor,{...member,person_id:'A'}),false);assert.equal(mayDelegate(actor,{...member,base_roles:['admin','player']}),false);assert.equal(mayDelegate(actor,{...member,base_roles:['owner']}),false);assert.equal(mayDelegate(actor,{...member,status:'inactive'}),false);
 assert.deepEqual(normalizeDelegation(['player','league_director']),['league_director','player']);for(const x of [[],['owner'],['admin'],['player','player'],['unknown']])assert.throws(()=>normalizeDelegation(x));
});

test('V1 release workflow: calendar to registered bracket to confirmed player results to isolated recovery',()=>{
 const w=fresh(),org={id:'SCD-test',name:'SCD'},t={config:{name:'Weekly acceptance',mode:'Tournament',kind:'weekly',draw:'singles',seeding:'seeded',format:'double',equipment:'Steel tip',fee:0,added:0,deduction:0,matchPlan:[rules],venue:'Synthetic hall',date:'',startTime:'19:00',series:'',division:'',locationId:null}};
 let n=0;const uid=()=>String(++n);w.drafts=recurringDrafts(w,t,'2027-02-01',2,7,uid);const d=w.drafts[0];d.registrations=rosterFromText('Practice A\nPractice B\nPractice C\nPractice D','singles','Tournament');d.registrations.forEach(r=>r.checked=true);
 const entries=makeEntries(selectRegistrations(d),d.draw,d.seeding,uid),{registrations,launchedEventId,id,...config}=d;
 const e={...config,id:uid(),draftId:id,org:w.org,rules:config.matchPlan[0],entries,paid:[],matches:buildBracket(entries.map(x=>x.id),d.format)};settle(e);d.launchedEventId=e.id;w.events.push(e);w.selected=e.id;
 assert.ok(validateWorkspace(w,'SCD'));assert.equal(calendarRows(w).length,2);
 while(e.matches.some(m=>ready(e,m))){const m=e.matches.find(x=>ready(e,x));const op=(action,input)=>applyMatchCommand(w,{eventId:e.id,matchId:m.id,expectedVersion:commandVersion(m),action,input});op('start');op('visit',{darts:[{n:1,m:2}]});op('confirm');assert.ok(validateWorkspace(w,'SCD'));}
 assert.ok(champion(e));assert.equal(bracketLayout(e.matches).flatMap(g=>g.nodes).length,e.matches.length);const profiles=competitionProfiles(w);assert.ok(profiles.length);assert.ok(playerMatchLog(w,profiles[0].key).length);
 const viewer=projectWorkspace(w,'SCD',accessPolicy(['player']));assert.equal(viewer.drafts,undefined);assert.equal(viewer.events[0].paid,undefined);
 const snapshot=makeBackup(org,10,1,w),restored=JSON.parse(JSON.stringify(snapshot));assert.ok(inspectBackup(restored,org).valid);assert.equal(champion(restored.state.events[0]),champion(e));assert.equal(calendarRows(restored.state).length,2);
});

import {runExpandedSandbox} from './sandbox.mjs';
test('expanded sandbox exercises 13 reproducible acceptance scenarios without production writes',()=>{const results=runExpandedSandbox();assert.equal(results.length,13);for(const r of results){console.log('SANDBOX '+r.name+' | '+(r.passed?'PASS':'FAIL')+' | matches='+r.scored+' visits='+r.visits+' | '+r.detail);assert.ok(r.passed,r.name+': '+r.detail);}assert.deepEqual(runExpandedSandbox(),results);console.log('SANDBOX TOTAL matches='+results.reduce((n,r)=>n+r.scored,0)+' visits='+results.reduce((n,r)=>n+r.visits,0));});

import {newSimulation,simStep,simEvent,simSummary,setSkill,takeOver,releaseManual,manualCommand,parsePracticeDarts,runStressCase} from './interactive-sandbox.mjs';
test('interactive sandbox uses reproducible seeded legal scores, multiple boards and manual takeover',()=>{
 const config={count:8,format:'double',game:'501',best:3,boards:3,seed:123},a=newSimulation(config),b=newSimulation(config);
 assert.deepEqual(a,b);const p=Object.keys(a.skills)[0];setSkill(a,p,'expert','steady');setSkill(b,p,'expert','steady');simStep(a);simStep(b);assert.deepEqual(a,b);assert.equal(simSummary(a).active,3);
 const m=simEvent(a).matches.find(m=>m.board),id=m.id;takeOver(a,id);const old=commandVersion(m);simStep(a);assert.equal(commandVersion(m),old);manualCommand(a,'visit',{darts:parsePracticeDarts('S20 MISS T20')},old);assert.throws(()=>manualCommand(a,'visit',{total:60,used:3},old));manualCommand(a,'undo');releaseManual(a);assert.throws(()=>setSkill(a,p,'beginner','normal'));
 for(let i=0;!a.done&&i<10000;i++)simStep(a);assert.ok(a.done);assert.ok(simSummary(a).champion);assert.ok(validateWorkspace(a.state,a.state.org));assert.equal(simSummary(a).placements.length,8);
});
test('interactive simulation handles 128 entries, odd triples, full league and variable cricket scoring',()=>{
 for(const config of [{count:128,game:'301',best:1,boards:32},{count:18,draw:'blind3',game:'301',format:'double',best:1},{count:6,format:'league',game:'cricket',best:1}]){
 const s=newSimulation(config);for(let i=0;!s.done&&i<10000;i++)simStep(s);assert.ok(s.done);assert.ok(validateWorkspace(s.state,s.state.org));assert.equal(simSummary(s).active,0);if(config.format==='league')assert.equal(simSummary(s).completed,15);}
});
test('100 seeded stress competitions finish with reconciled placements or standings',()=>{
 let matches=0,visits=0;for(let i=0;i<100;i++){const r=runStressCase(i);matches+=r.matches;visits+=r.visits;}assert.ok(matches>=500&&visits>matches);console.log('INTERACTIVE STRESS 100 competitions, '+matches+' matches, '+visits+' visits');
});

import {navigation,dashboardSummary,registrationSummary,matchFilter,calendarFilter,calendarMonth} from './ux.mjs';
test('UX navigation retains authorized modes and hides management from directors',()=>{const manager=navigation(accessPolicy(['owner']),'Tournament').flatMap(x=>x[1].map(y=>y[0])),director=navigation(accessPolicy(['league_director']),'League').flatMap(x=>x[1].map(y=>y[0]));assert.ok(manager.includes('home')&&manager.includes('sandbox')&&manager.includes('competition-Tournament'));assert.ok(director.includes('competition-League')&&!director.includes('competition-Tournament')&&!director.includes('admin')&&!director.includes('locations'));});
test('UX registration readiness prevents undersized draws and unpaid or absent paid entrants',()=>{const d={draw:'blind',fee:500,registrations:Array.from({length:4},(_,i)=>({checked:true,paid:true,members:['P'+i]}))};assert.equal(registrationSummary(d).ready,true);d.registrations[0].paid=false;assert.equal(registrationSummary(d).ready,false);d.registrations[0].paid=true;d.registrations[0].checked=false;assert.equal(registrationSummary(d).paidAbsent,1);assert.equal(registrationSummary(d).ready,false);});
test('UX calendar and dashboard derive existing data without changing workspace',()=>{const w=fresh(),before=structuredClone(w);assert.equal(dashboardSummary(w).active,0);assert.deepEqual(w,before);const rows=[{date:'2028-02-29',mode:'League',name:'League A'}];assert.equal(calendarMonth(rows,'2028-02').filter(Boolean).length,29);assert.equal(calendarMonth(rows,'2028-02').at(-1).rows.length,1);assert.equal(calendarFilter(rows,'Tournament','').length,0);assert.equal(matchFilter({board:1,game:{}},'live',true),true);});

import {ownPlayerView} from './player-portal.mjs';
test('personal player view uses exact linked identity only and excludes other player payment and registration data',()=>{const e=mk(4,'single'),w=workspace(e);e.entries[0].memberRefs=['nexus:NX-0000001'];e.entries[1].memberRefs=['nexus:NX-0000002'];finishAll(e);w.drafts=[{name:'Mine',date:'2027-01-01',venue:'Training',launchedEventId:null,registrations:[{playerRef:'nexus:NX-0000001',checked:true,paid:true},{playerRef:'nexus:NX-0000002',checked:false,paid:false}]}];const p=ownPlayerView(w,'NX-0000001');assert.equal(p.events.length,1);assert.ok(p.matches.length);assert.equal(p.registrations.length,1);assert.equal(p.registrations[0].paid,undefined);assert.equal(ownPlayerView(w,'NX-0000099').events.length,0);assert.equal(ownPlayerView(w,'NX-0000099').registrations.length,0);});

import {calendarPeriod} from './ux.mjs';
test('week and day calendar boundaries preserve venue-local ISO dates',()=>{const rows=[{date:'2027-01-01',name:'Event'}];assert.equal(calendarPeriod(rows,'2027-01-01','week')[0].date,'2026-12-27');assert.equal(calendarPeriod(rows,'2027-01-01','week').flatMap(d=>d.rows).length,1);assert.equal(calendarPeriod(rows,'2027-01-01','day')[0].rows.length,1);});

import {hasUnsubmittedScore,scoreRefreshDecision,boardStatus} from './ux.mjs';
test('live score refresh never overwrites a pending visit, including a zero visit',()=>{assert.equal(hasUnsubmittedScore('total','0',[]),true);assert.equal(hasUnsubmittedScore('total','',[]),false);assert.equal(hasUnsubmittedScore('segment','',[{n:0,m:0}]),true);assert.equal(scoreRefreshDecision({sameContext:true,dirty:true,oldVersion:1,newVersion:2,available:true}),'defer');assert.equal(scoreRefreshDecision({sameContext:true,dirty:false,oldVersion:1,newVersion:2,available:true}),'render');assert.equal(scoreRefreshDecision({sameContext:true,dirty:false,oldVersion:1,newVersion:1,available:true}),'adopt');assert.equal(scoreRefreshDecision({sameContext:true,dirty:false,oldVersion:1,newVersion:1,available:false}),'render');});
test('board status gives real assignments and external reservations precedence over availability',()=>{assert.equal(boardStatus({occupied:true,reserved:true,enabled:true}),'occupied');assert.equal(boardStatus({reserved:true,enabled:true}),'reserved');assert.equal(boardStatus({enabled:true,active:false}),'unavailable');assert.equal(boardStatus({enabled:true}),'available');});

import {canScore,scorerWorkspace} from './access.mjs';
test('restricted scorer can score only assigned started matches and cannot mutate workspace or access finances',()=>{const e=mk(4,'single'),w=workspace(e),m=e.matches.find(x=>ready(e,x)),a=accessPolicy(['scorer']);assert.ok(a.readOnly&&a.scorer);assert.equal(canScore(a,e,m,'visit'),false);applyMatchCommand(w,{eventId:e.id,matchId:m.id,action:'start',expectedVersion:0});assert.ok(canScore(a,e,m,'visit'));assert.equal(canScore(a,e,m,'withdraw_entry'),false);assert.equal(canScore(a,e,m,'start'),false);const p=scorerWorkspace(w,w.org);assert.equal(p.events[0].paid,undefined);assert.equal(p.events[0].entries[0].memberRefs,undefined);assert.equal(p.events[0].matches.find(x=>x.id===m.id).game.leg.remaining[0],e.rules.start);assert.throws(()=>mergeWorkspace(w,p,w.org,a,()=>true));});
test('fixed roster identity links survive draw and are not guessed',()=>{const rows=[{label:'A',members:['Alice','Guest'],memberRefs:['nexus:NX-A',null]},{label:'B',members:['Bob','Guest B']}];const x=makeEntries(rows,'fixed','seeded',(()=>{let n=0;return()=>String(++n)})());assert.deepEqual(x[0].memberRefs,['nexus:NX-A',null]);assert.equal(x[1].memberRefs,undefined);});

import {trainingCommand,trainingView,trainingRevision} from './training.mjs';
test('persistent training uses only synthetic state, survives serialized resume and rejects stale operations',()=>{let s=trainingCommand(null,{action:'create',config:{count:8,game:'301',best:1,boards:4},state:{org:'production'}});assert.equal(s.state.org,'NEXUS Training Sandbox');s=trainingCommand(s,{action:'advance',ticks:1});const b=trainingView(s).boards[0],before=structuredClone(s),reloaded=JSON.parse(JSON.stringify(s));s=trainingCommand(reloaded,{action:'visit',matchId:b.id,matchVersion:b.version,input:{total:60,used:3}});assert.equal(trainingView(s).boards[0].visits,b.visits+1);assert.deepEqual(reloaded,before);assert.throws(()=>trainingCommand(s,{action:'visit',matchId:b.id,matchVersion:b.version,input:{total:60,used:3}}));assert.throws(()=>trainingCommand(s,{action:'advance',ticks:21}));assert.equal(trainingRevision({revision:'2'},{expectedRevision:2},'a','h').revision,3);assert.throws(()=>trainingRevision({revision:'2'},{expectedRevision:1},'a','h'));assert.equal(trainingRevision({revision:'2',last_operation:'op',last_actor:'a',last_request_hash:'h'},{operationId:'op',expectedRevision:1},'a','h').duplicate,true);});

import {addPlayer,addTeam,playerAvailable,combineRegistrations,cleanPlayerName} from './player-directory.mjs';
test('central player picker reuses canonical identity, blocks duplicate names/IDs, supports archive and fixed team rosters',()=>{let n=0;const uid=()=>String(++n),a={ref:'nexus:NX-0000001',name:'Practice A'},b={ref:'legacy:historic-1',name:'Practice B'};const rows=addPlayer([],a,uid);assert.equal(rows[0].playerRef,a.ref);assert.equal(playerAvailable(rows,{...a,name:'Renamed'}),false);assert.throws(()=>addPlayer(rows,{ref:'nexus:NX-0000002',name:'practice  a'},uid));assert.equal(addPlayer(rows,b,uid)[1].playerRef,b.ref);const teams=addTeam([],'Practice team',[a,b],'Tournament',uid);assert.deepEqual(teams[0].memberRefs,[a.ref,b.ref]);assert.throws(()=>addTeam([],'Practice team',[a,b],'League',uid));assert.throws(()=>combineRegistrations(rows,[{id:'x',label:'Practice A',members:['Practice A']} ]));assert.equal(cleanPlayerName('  Practice   Name  '),'Practice Name');});

import {priorRosterSources,rosterRefs,reuseRoster,addVisiblePlayers} from './player-directory.mjs';
test('repeat registration copies only previously checked-in linked players using current directory names, without payment or attendance',()=>{let n=0;const uid=()=> 'new'+(++n),a={ref:'nexus:NX-1',name:'Current A'},b={ref:'legacy:B',name:'B'},c={ref:'nexus:NX-3',name:'C'};const source={id:'old',mode:'Tournament',draw:'blind',name:'Last Friday',date:'2026-12-04',launchedEventId:'e',registrations:[{id:'a',label:'Old A',members:['Old A'],playerRef:a.ref,checked:true,paid:true},{id:'b',label:'B',members:['B'],playerRef:b.ref,checked:true,paid:true},{id:'c',label:'C',members:['C'],playerRef:c.ref,checked:false,paid:false},{id:'g',label:'Guest',members:['Guest'],checked:true,paid:true}]};const snapshot=structuredClone(source);assert.equal(priorRosterSources({drafts:[source],events:[{id:'e'}]},'Tournament','singles').length,1);assert.equal(priorRosterSources({drafts:[source],events:[{id:'e'}]},'League','fixed').length,0);assert.deepEqual(rosterRefs(source,'singles'),[a.ref,b.ref]);const result=reuseRoster(addPlayer([],b,uid),source,'singles','Tournament',[a,b,c],uid);assert.equal(result.added.length,1);assert.equal(result.added[0].label,'Current A');assert.equal(result.added[0].checked,false);assert.equal(result.added[0].paid,false);assert.equal(result.skipped.length,2);assert.deepEqual(source,snapshot);assert.deepEqual(addVisiblePlayers(result.rows,[a,b,c],uid).added,[c.ref]);});
test('reuse of a named team is atomic and skips partially linked or unavailable rosters',()=>{const p=Array.from({length:5},(_,i)=>({ref:'nexus:NX-'+i,name:'Player '+i})),source={registrations:[{label:'A',members:p.map(x=>x.name),memberRefs:p.map(x=>x.ref),checked:true,paid:true}]};assert.equal(reuseRoster([],source,'fixed','League',p.slice(0,4),()=> 'x').added.length,0);const r=reuseRoster([],source,'fixed','League',p,()=> 'x');assert.equal(r.added.length,1);assert.deepEqual(r.added[0].memberRefs,p.map(x=>x.ref));assert.equal(r.added[0].paid,false);});

import {directoryVenues,matchesVenue,venueMapGroups,mapsLink} from './venue-directory.mjs';
test('venue discovery deduplicates linked records and separates reported, configured and unknown capacity',()=>{const l={id:'a',name:'Big’s',city:'Houston',state:'TX',active:true,address1:'Street',boards:[{dartType:'Steel tip',enabled:true}]},v=[{id:'b',name:"Big's",research:{global_location_id:'a'}},{id:'c',name:'Unknown',city:'Spring',state:'TX',platforms:['bullshooter'],status:'active'},{id:'d',name:'Both',city:'College Station',state:'TX',research:{reported_boards:{steel:4,soft:3}},status:'active'}];const r=directoryVenues([l],v);assert.equal(r.length,3);assert.equal(r[1].capacity,null);assert.equal(r[1].enabled,null);assert.equal(r[2].capacity,7);assert.equal(matchesVenue(r[1],{equipment:'soft'}),true);assert.equal(matchesVenue(r[1],{minimum:2}),false);assert.equal(matchesVenue(r[2],{equipment:'both',minimum:6}),true);assert.equal(venueMapGroups(r).groups.length,3);assert.equal(venueMapGroups(r).groups.every(g=>!g.exact),true);assert.ok(mapsLink(r[0]).includes('google.com/maps/search'));});

test('configured venue with unknown inventory remains searchable by listed machines without inventing bookable boards',()=>{const l={id:'v',name:'Soft tip practice',city:'Spring',state:'TX',active:true,boards:[],inventoryKnown:false,reportedPlatforms:['DARTSLIVE']};const [v]=directoryVenues([l],[]);assert.equal(v.capacity,null);assert.equal(v.enabled,0);assert.equal(matchesVenue(v,{equipment:'soft',platform:'DARTSLIVE'}),true);assert.equal(matchesVenue(v,{minimum:2}),false);assert.equal(v.reportedPlatforms[0],'DARTSLIVE');});

import {regionalGeometry,mapViewBox} from './regional-map.mjs';
test('native regional geometry renders actual polygon and city marker positions',()=>{const g=regionalGeometry({features:[{geometry:{type:'Polygon',coordinates:[[[-96,29],[-95,29],[-95,30],[-96,29]]]},properties:{name:'Test'}}]},[{point:[29.76,-95.37],label:'Houston',venues:[{}]}]);assert.match(g.shapes[0].d,/^M.*L.*Z$/);assert.ok(g.markers[0].x>=0&&g.markers[0].x<=1000);assert.ok(g.markers[0].y>=0&&g.markers[0].y<=500);assert.equal(mapViewBox(1),'0 0 1000 500');});

import {coordinate,distanceMiles,searchDistance,modelMatches} from './venue-discovery.mjs';
test('venue radius uses individual address coordinates, excludes unmapped results only when radius set, and supports manufacturer/model',()=>{const a={name:'Near',latitude:29.76,longitude:-95.37,boards:[{manufacturer:'Arachnid',model:'Galaxy 3 (G3)'}]},b={name:'Far',latitude:30.63,longitude:-96.32},c={name:'Unknown'};assert.equal(distanceMiles(coordinate(a),coordinate(a)),0);assert.ok(distanceMiles(coordinate(a),coordinate(b))>70);assert.deepEqual(searchDistance([b,c,a],coordinate(a),10).map(v=>v.name),['Near']);assert.equal(searchDistance([b,c,a],coordinate(a),0).length,3);assert.ok(modelMatches(a,'arachnid g3'));assert.equal(modelMatches(a,'Winmau'),false);});

import {venueProposal,publicVenue,applyVenueProposal,verifyVenue,preserveVerification} from './venue-community.mjs';
test('community venue approval preserves operational inventory, clears stale address verification and never publishes private evidence',()=>{const a={id:'a',name:'Venue',address1:'1 Road',city:'Houston',postal:'77001',boards:[{id:1,model:'G3'}],latitude:29,longitude:-95,verification:{address:'2026-01-01',equipment:'2026-01-01'},contactName:'Private',email:'private@example.com',phone:'private',notes:'internal'};const p=venueProposal({target:'a',address1:'2 Road',details:'Moved next door',platform:'DARTSLIVE',model:'DARTSLIVE 3'}),r=applyVenueProposal([a],p,'b')[0];assert.equal(r.latitude,undefined);assert.deepEqual(r.boards,a.boards);assert.equal(r.verification.address,undefined);assert.equal(r.verification.equipment,undefined);assert.ok(r.reportedPlatforms.includes('DARTSLIVE'));const v=verifyVenue([r],'a','address','2026-12-11')[0];assert.equal(v.verification.address,'2026-12-11');assert.equal(preserveVerification([r],[v]),false);assert.equal(publicVenue(a).notes,undefined);assert.equal(publicVenue(a).email,undefined);assert.equal(publicVenue(a).phone,'');assert.throws(()=>venueProposal({name:'missing address',details:'Report'}));const n=applyVenueProposal([],venueProposal({name:'New Bar',address1:'1 Road',city:'Houston',postal:'77001',details:'Saw a dartboard'}),'id')[0];assert.equal(n.boards.length,0);assert.equal(n.inventoryKnown,false);});

test('community counts are nonbookable and verified details cannot be silently modified through workspace saves',()=>{const p=venueProposal({name:'Practice',address1:'123 Road',city:'Houston',postal:'77001',details:'Saw boards',steel:'2',soft:'4'});const l=applyVenueProposal([],p,'a')[0];assert.deepEqual(l.communityInventory,{steel:2,soft:4});assert.deepEqual(l.boards,[]);assert.throws(()=>venueProposal({...p,steel:129}));const v=verifyVenue([l],'a','address','2026-12-11')[0];assert.equal(preserveVerification([v],[{...v,address1:'456 Road'}]),false);assert.equal(preserveVerification([v],[{...v,verification:{}}]),true);});

test('manual new venue with seven soft-tip boards and blank optional contacts saves alongside mixed and additional-platform community records',()=>{
 const mixed={...venue('mixed'),name:'Mixed test venue',communityBoardReport:{source:'MaxTheCap',checkedOn:'2026-12-11',total:17,soft:8,steel:9,platformCounts:{BullShooter:8}}};
 const radikal={...venue('radikal'),communityBoardReport:{source:'MaxTheCap',checkedOn:'2026-12-11',total:13,soft:13,steel:0,platformCounts:{BullShooter:10,DARTSLIVE:2,'Radikal Darts':1}}};
 const medalist={...venue('medalist'),communityBoardReport:{source:'MaxTheCap',checkedOn:'2026-12-11',total:14,soft:14,steel:0,platformCounts:{BullShooter:5,Medalist:9}}};
 const fresh={...venue('fresh'),name:'New venue',address1:'20727 FM 362',city:'Waller',state:'TX',postal:'77484',country:'USA',boards:Array.from({length:7},(_,i)=>({id:i+1,label:'Board '+(i+1),dartType:'Soft tip',type:'Electronic dartboard cabinet',manufacturer:'Arachnid',model:'Galaxy 3 (G3)',platform:'BullShooter',enabled:true})),inventoryKnown:true,reportedPlatforms:['BullShooter']};
 const prior=[mixed,radikal,medalist];assert.ok(validateLocations([...prior,fresh]));assert.ok(validateGlobalChange(prior,[...prior,fresh],[],isDeepStrictEqual));assert.equal(fresh.email,'');assert.equal(fresh.website,'');assert.equal(fresh.latitude,undefined);
 const invalid=structuredClone(mixed);invalid.communityBoardReport.platformCounts.BullShooter=9;assert.equal(validateLocations([invalid]),false);
 invalid.communityBoardReport.platformCounts.BullShooter=8;invalid.communityBoardReport.steel=10;assert.equal(validateLocations([invalid]),false);
 const steelOnly={...mixed,communityBoardReport:{source:'MaxTheCap',checkedOn:'2026-12-11',total:4,soft:0,steel:4,platformCounts:{}}};assert.ok(validateLocations([steelOnly]));
 const legacy={...mixed,communityBoardReport:{source:'MaxTheCap',checkedOn:'2026-12-11',total:4,soft:4,platformCounts:{BullShooter:4}}};assert.ok(validateLocations([legacy]));
});
