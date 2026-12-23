// In-memory synthetic scenarios only. Never accepts production state, uses storage or calls APIs.
import {buildBracket,fixtures,settle,ready,champion,placements,payouts,standings,entrants,checkout,name,matchRules,entry} from './engine.mjs';
import {rosterFromText,selectRegistrations,makeEntries} from './director.mjs';
import {applyMatchCommand,commandVersion} from './match-commands.mjs';
import {fixtureSchedule,setFixtureSchedule,playerStatistics} from './league.mjs';
import {defaultPolicy,seriesRows,finalReadiness} from './series.mjs';
import {majorSchedule} from './major.mjs';
import {accessPolicy,projectWorkspace,blankWorkspace} from './access.mjs';
import {makePlayoffDraft} from './playoffs.mjs';
import {calendarRows,recurringDrafts} from './analytics.mjs';
import {competitionProfiles} from './profiles.mjs';
const org='Synthetic Sandbox';
const rules={game:'01',start:301,in:'open',out:'double',cricket:'standard',best:1};
const check=(ok,message)=>{if(!ok)throw Error(message)};
function rejects(fn){try{fn();return false}catch{return true}}
function create(state,{id,draw='singles',format='single',kind='oneoff',names,series='',date='2027-01-01',mode='Tournament',leagueSheet,majorId,plan=[rules],locationId=null,equipment='Steel tip'}){
 const d={id:'draft-'+id,name:'Simulation '+id,mode,kind,draw,seeding:'seeded',format,equipment,fee:500,added:0,deduction:0,venue:'Synthetic venue',date,startTime:'19:00',series,division:'Training',locationId,matchPlan:structuredClone(plan),...(leagueSheet?{leagueSheet}:{}),...(majorId?{majorId}:{}),registrations:rosterFromText(names,draw,mode),launchedEventId:null};
 check(rejects(()=>selectRegistrations(d)),'Unchecked registrations must not launch');
 d.registrations.forEach(r=>{r.checked=true;});check(rejects(()=>selectRegistrations(d)),'Unpaid registrations must not launch');d.registrations.forEach(r=>{r.paid=true;});
 let n=0;const entries=makeEntries(selectRegistrations(d),draw,'seeded',()=>id+'-P'+(++n),x=>[...x]);
 const {registrations,launchedEventId,id:draftId,...config}=d;
 const e={...config,id,draftId,org,rules:d.matchPlan[0],entries,paid:[],matches:mode==='League'?fixtures(entries.map(x=>x.id)):buildBracket(entries.map(x=>x.id),format)};
 settle(e);d.launchedEventId=e.id;state.drafts.push(d);state.events.push(e);return e;
}
function op(state,e,m,action,input,version=commandVersion(m)){return applyMatchCommand(state,{eventId:e.id,matchId:m.id,action,input,expectedVersion:version});}
function score(state,e,m,side=0){
 if(!m.game)op(state,e,m,'start',e.leagueSheet?{lineup:[[[0],[0]]]}:undefined);
 // Actual 301 checkout using legal totals, both sides throw, no invented direct result.
 if(side===1)op(state,e,m,'visit',{total:0,used:3});
 op(state,e,m,'visit',{total:180,used:3});op(state,e,m,'visit',{total:0,used:3});op(state,e,m,'visit',{total:121,used:3});op(state,e,m,'confirm');
}
function complete(state,e,reset=false){let n=0;while(e.matches.some(m=>ready(e,m))){const m=e.matches.find(m=>ready(e,m));score(state,e,m,reset&&m.stage==='Final'?1:0);check(++n<=e.matches.length,'Bracket did not settle');}check(e.matches.every(m=>m.result),'Unresolved matches');return n;}
const cases=[
 ['Weekly blind draw',()=>{const w=blankWorkspace(org);const e=create(w,{id:'weekly',draw:'blind',format:'double',names:'Practice A\nPractice B\nPractice C\nPractice D\nPractice E\nPractice F\nPractice G\nPractice H'});check(e.entries.length===4,'Wrong pair count');check(new Set(e.entries.flatMap(p=>p.members)).size===8,'Duplicate participant');const n=complete(w,e,true);check(n===7&&champion(e)&&placements(e).length===4,'Incorrect reset or placements');const p=payouts(e);check(p.pool===4000&&p.awards.reduce((a,x)=>a+x.cents,0)+p.unallocated===p.pool,'Payout mismatch');return n+' scored matches, grand-final reset, $40 synthetic prize pool reconciled.';}],
 ['Independent scoring boards and stale device',()=>{const w=blankWorkspace(org);const e=create(w,{id:'boards',names:'Practice A\nPractice B\nPractice C\nPractice D'});const [a,b]=e.matches.filter(m=>ready(e,m));op(w,e,a,'start');op(w,e,b,'start');check(a.board!==b.board,'Board collision');const version=commandVersion(a);op(w,e,a,'visit',{total:180,used:3});check(rejects(()=>op(w,e,a,'visit',{total:180,used:3},version)),'Stale command was accepted');op(w,e,b,'visit',{total:180,used:3});check(a.game.leg.remaining[0]===121&&b.game.leg.remaining[0]===121,'Score not isolated');const saved=JSON.parse(JSON.stringify(w));check(saved.events[0].matches[0].game.leg.remaining[0]===121,'Serialization lost score');return 'Two board commands accepted; stale same-match command rejected; serialized state retained.';}],
 ['City Singles qualification and final',()=>{const w=blankWorkspace(org);const p=defaultPolicy(w,'Training series');p.threshold=100;p.dates=['2027-01-01','2027-02-01'];w.seriesPolicies[org+'|Training series']=p;for(const [i,date] of p.dates.entries()){const e=create(w,{id:'qual-'+i,kind:'qualifier',series:'Training series',date,names:'Practice A\nPractice B\nPractice C\nPractice D'});complete(w,e);if(!i)check(!finalReadiness(w,'Training series').ready,'Premature final allowed');}check(finalReadiness(w,'Training series').ready,'Final not unlocked');const eligible=seriesRows(w,'Training series').filter(r=>r.eligible);const e=create(w,{id:'final',kind:'series_final',series:'Training series',names:eligible.map(r=>r.name).join('\n')});complete(w,e);check(champion(e),'No champion');return eligible.length+' eligible players, final completed after both qualifiers.';}],
 ['League fixture calendar and standings',()=>{const w=blankWorkspace(org,'League');const names=['A','B','C'].map(t=>'Practice Team '+t+' | '+[1,2,3,4,5].map(n=>'Practice '+t+n).join(', ')).join('\n');const e=create(w,{id:'league',mode:'League',draw:'fixed',format:'roundrobin',kind:'league',names,leagueSheet:{playAll:false,winPoints:3,lineupSizes:[1],roundIntervalDays:7}});setFixtureSchedule(e,e.matches[0],'2027-01-09','20:00');check(fixtureSchedule(e,e.matches[0]).date==='2027-01-09','Fixture edit failed');complete(w,e);check(standings(e).reduce((s,r)=>s+r.played,0)===6,'Wrong standings totals');check(e.matches.some(m=>playerStatistics(e,m).length>0),'Missing player stats');check(rejects(()=>setFixtureSchedule(e,e.matches[0],'2027-01-10','20:00')),'Completed fixture editable');return '3 fixtures completed, lineups scored, standings reconciled, completed calendar locked.';}],
 ['Major-event conflict and access privacy',()=>{const w=blankWorkspace(org);w.majorEvents.push({id:'major',name:'Synthetic major',startDate:'2027-01-01',endDate:'2027-01-02',locationId:null,notes:''});const a=create(w,{id:'major-a',kind:'major',majorId:'major',names:'Practice A\nPractice B'});create(w,{id:'major-b',kind:'major',majorId:'major',names:'Practice A\nPractice C'});check(majorSchedule(w,'major').warnings.length===1,'Missing conflict warning');const view=projectWorkspace(w,org,accessPolicy(['player']));check(!('drafts' in view)&&!('paid' in view.events[0]),'Viewer exposed private records');complete(w,a);check(competitionProfiles(w).length>0,'No derived statistics');return 'Participant clash detected; viewer projection excludes registration and payments.';}]
];
export function runSandbox(){return cases.map(([name,fn])=>{try{return {name,passed:true,detail:fn()}}catch(e){return {name,passed:false,detail:e.message}}});}

const players=n=>Array.from({length:n},(_,i)=>'Practice Player '+String(i+1).padStart(3,'0')).join('\n');
const teams=n=>Array.from({length:n},(_,i)=>'Practice Team '+(i+1)+' | '+Array.from({length:5},(_,j)=>'Practice '+(i+1)+'-'+(j+1)).join(', ')).join('\n');
const miss={n:0,m:0};
function play(w,e,m,side=0){
 const plan=matchRules(e),sheet=e.leagueSheet;
 const input=sheet?{lineup:sheet.lineupSizes.map(n=>[Array.from({length:n},(_,i)=>i),Array.from({length:n},(_,i)=>i)]),...(sheet.handicapMode==='manual_start'?{handicaps:plan.map(r=>r.game==='01'?[r.start,r.start-100]:null)}:{})}:undefined;
 if(!m.game)op(w,e,m,'start',input);
 let visits=0;
 while(!m.result){
  const g=m.game,r=g.rules,l=g.leg,p=l.turn;
  if(g.winner!==null){op(w,e,m,'confirm');continue;}
  let shot;
  if(r.game==='01'){
   if(p!==side){shot={total:l.remaining[p]>60?45:0,used:3};}
   else{
    const remain=l.remaining[p];let darts=null;
    for(let n=1;n<=3&&!darts;n++)darts=checkout(remain,n,r.out);
    shot=darts?{darts}:{total:60,used:3};
   }
  }else{
   if(p!==side)shot={darts:[miss,miss,miss]};
   else{
    const targets=[20,19,18,17,16,15],open=targets.filter((_,i)=>l.marks[p][i]<3);
    shot=open.length?{darts:[...open.slice(0,3).map(n=>({n,m:3})),...Array(Math.max(0,3-open.length)).fill(miss)]}:{darts:[{n:25,m:2},{n:25,m:1}]};
   }
  }
  op(w,e,m,'visit',shot);check(++visits<350,'Scoring simulation did not terminate');
 }
 return visits;
}
function playAll(w,e,forceReset=false){
 let scored=0,visits=0;
 while(e.matches.some(m=>ready(e,m))){const m=e.matches.find(m=>ready(e,m)),side=m.stage==='Final'&&forceReset?1:((Number(m.id.slice(1))%3===0&&m.stage!=='Final')?1:0);visits+=play(w,e,m,side);check(++scored<=e.matches.length,'Simulation did not settle');}
 check(e.matches.every(m=>m.result),'Unresolved bracket or fixture');return {scored,visits};
}
function report(w,detail,counts={}){
 const events=w.events.map(e=>({name:e.name,mode:e.mode,format:e.format,entries:e.entries.length,champion:champion(e)?name(e,champion(e)):null,rows:e.matches.filter(m=>m.result&&!m.result.bye&&!m.result.skip).map(m=>({id:m.id,stage:m.stage,round:m.round,players:entrants(e,m).map(id=>name(e,id)),winner:name(e,m.result.winner),legs:m.result.legs??[],status:m.result.walkover||m.result.concession||'scored',visits:[...(m.completedGames??[]),...(m.game?[m.game]:[])].reduce((n,g)=>n+g.history.length,0)})),standings:e.mode==='League'?standings(e):[]}));
 return {detail,events,scored:counts.scored??events.reduce((n,e)=>n+e.rows.filter(r=>r.status==='scored').length,0),visits:counts.visits??events.reduce((n,e)=>n+e.rows.reduce((a,r)=>a+r.visits,0),0)};
}
const expanded=[
 ['A2 · 16-player 501 singles, best of 3',()=>{const w=blankWorkspace(org),e=create(w,{id:'501-singles',names:players(16),plan:[{...rules,start:501,best:3}]});const n=playAll(w,e);check(n.scored===15&&champion(e)&&placements(e).length===16,'Incorrect bracket completion');check(competitionProfiles(w).length===16,'Missing player profiles');return report(w,'15 matches; legal 501 scoring, best-of-three legs, champion and all 16 placements verified.',n);}],
 ['A2 · 24-player soft-tip blind doubles',()=>{const w=blankWorkspace(org),e=create(w,{id:'soft-blind',draw:'blind',format:'double',names:players(24),equipment:'Soft tip'});const n=playAll(w,e,true);check(n.scored===23&&champion(e)&&placements(e).length===12,'Double elimination or reset mismatch');check(payouts(e).pool===12000,'Entry fee pool mismatch');return report(w,'12 pairs; 23 scored matches including reset; synthetic $120 prize pool.',n);}],
 ['A2 · 18-player blind triples',()=>{const w=blankWorkspace(org),e=create(w,{id:'triples',draw:'blind3',names:players(18),format:'single'});const n=playAll(w,e);check(n.scored===5&&e.entries.every(x=>x.members.length===3),'Triple draw mismatch');return report(w,'Six triples, non-power-of-two bracket and automatic byes.',n);}],
 ['A3 · Mixed 501 and Cricket match sets',()=>{const w=blankWorkspace(org),e=create(w,{id:'mixed',names:players(8),plan:[{...rules,start:501},{...rules,game:'cricket'},{...rules,start:301}]});const n=playAll(w,e);const profiles=competitionProfiles(w);check(profiles.some(p=>p.dartsCricket>0&&p.darts01>0),'Mixed stats missing');check(n.scored===7,'Bracket mismatch');return report(w,'Seven matches with 01 and standard Cricket sets; individual darts, total visits, set confirmation, PPD and MPR.',n);}],
 ['A3 · Bust, undo, stale entry and reconnect',()=>{const w=blankWorkspace(org),e=create(w,{id:'correction',names:players(2)}),m=e.matches[0];op(w,e,m,'start');op(w,e,m,'visit',{total:180,used:3});op(w,e,m,'visit',{total:0,used:3});const before=JSON.stringify(m.game.leg);op(w,e,m,'visit',{total:180,used:3});check(m.game.leg.remaining[0]===121,'Bust changed remaining score');op(w,e,m,'undo');check(JSON.stringify(m.game.leg)===before,'Undo mismatch');check(rejects(()=>op(w,e,m,'visit',{total:121,used:3},0)),'Stale score accepted');const restored=JSON.parse(JSON.stringify(w)),re=restored.events[0],rm=re.matches[0];op(restored,re,rm,'visit',{total:121,used:3});op(restored,re,rm,'confirm');check(champion(re),'Reconnect simulation lost state');return report(restored,'Bust, undo, stale version rejection and serialized restart verified.');}],
 ['A4 · Six-team league and postseason',()=>{const w=blankWorkspace(org,'League'),e=create(w,{id:'season',names:teams(6),mode:'League',kind:'league',draw:'fixed',format:'roundrobin',leagueSheet:{playAll:false,winPoints:3,lineupSizes:[2],roundIntervalDays:7,handicapMode:'manual_start'}});setFixtureSchedule(e,e.matches[0],'2027-01-09','20:00');check(rejects(()=>makePlayoffDraft(w,e,6,'single',()=> 'no')),'Premature playoff accepted');const n=playAll(w,e);check(n.scored===15&&standings(e).reduce((s,r)=>s+r.played,0)===30,'League standings mismatch');let i=0;const uid=()=> 'post-'+(++i),d=makePlayoffDraft(w,e,6,'single',uid);d.registrations.forEach(r=>r.checked=true);const entries=makeEntries(selectRegistrations(d),d.draw,d.seeding,uid),{id,registrations,launchedEventId,...config}=d,p={...config,id:uid(),draftId:id,org,rules:d.matchPlan[0],entries,paid:[],matches:buildBracket(entries.map(x=>x.id),d.format)};settle(p);d.launchedEventId=p.id;w.drafts.push(d);w.events.push(p);const x=playAll(w,p);check(x.scored===5&&champion(p),'Postseason incomplete');return report(w,'15 league fixtures, manual handicaps, two-player lineups and five playoff matches; all six teams qualified for this synthetic policy.',{scored:n.scored+x.scored,visits:n.visits+x.visits});}],
 ['A5 · Board capacity and withdrawal',()=>{const w=blankWorkspace(org),l={id:'practice',name:'Fictional training venue',active:true,address1:'',address2:'',city:'',state:'TX',postal:'',country:'USA',contactName:'',phone:'',email:'',website:'',notes:'',boards:[{id:1,label:'Steel 1',dartType:'Steel tip',type:'Bristle dartboard',model:'Practice',platform:'NEXUS',enabled:true},{id:2,label:'Steel 2',dartType:'Steel tip',type:'Bristle dartboard',model:'Practice',platform:'NEXUS',enabled:false}]};w.locations=[l];const e=create(w,{id:'capacity',names:players(4),format:'double',locationId:l.id}),[a,b]=e.matches.filter(m=>ready(e,m));check(rejects(()=>applyMatchCommand(w,{eventId:e.id,matchId:a.id,action:'assign',expectedVersion:0},[{locationId:l.id,board:1}])),'Cross-org reserved board assigned');op(w,e,a,'start');check(rejects(()=>op(w,e,b,'start')),'Unavailable board assigned');op(w,e,a,'visit',{total:60,used:3});const loser=entrants(e,a)[0];op(w,e,a,'concede_active',{entryId:loser,reason:'event_withdrawal'});check(!a.board&&a.game.history.length===1,'Concession failed to retain score or release board');playAll(w,e);check(champion(e)!==loser,'Withdrawn player returned');return report(w,'Disabled and externally reserved boards rejected; active withdrawal retained recorded darts and released board.');}],
 ['A6 · Recurring drafts and recovery replay',()=>{const w=blankWorkspace(org),e=create(w,{id:'recovery',names:players(4)});playAll(w,e);const d=w.drafts[0],{id,registrations,launchedEventId,...config}=d;const t={config};let i=0;const uid=()=> 'repeat-'+(++i);const dates=recurringDrafts(w,t,'2027-02-01',4,7,uid);w.drafts.push(...dates);check(recurringDrafts(w,t,'2027-02-01',4,7,uid).length===0,'Duplicate recurring draft');const restored=JSON.parse(JSON.stringify(w));check(champion(restored.events[0])===champion(e)&&calendarRows(restored).length===5,'Recovery mismatch');check(!('drafts' in projectWorkspace(restored,org,accessPolicy(['player']))),'Viewer exposed private drafts');return report(restored,'Four recurring drafts, duplicate suppression, exact JSON round-trip and read-only projection.');}]
];
export function runExpandedSandbox(){
 return [...runSandbox().map(r=>({...r,events:[],scored:0,visits:0})),...expanded.map(([name,fn])=>{try{return {name,passed:true,...fn()}}catch(e){return {name,passed:false,detail:e.message,events:[],scored:0,visits:0};}})];
}
