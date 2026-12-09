// In-memory synthetic scenarios only. Never accepts production state, uses storage or calls APIs.
import {buildBracket,fixtures,settle,ready,champion,placements,payouts,standings,entrants} from './engine.mjs';
import {rosterFromText,selectRegistrations,makeEntries} from './director.mjs';
import {applyMatchCommand,commandVersion} from './match-commands.mjs';
import {fixtureSchedule,setFixtureSchedule,playerStatistics} from './league.mjs';
import {defaultPolicy,seriesRows,finalReadiness} from './series.mjs';
import {majorSchedule} from './major.mjs';
import {accessPolicy,projectWorkspace,blankWorkspace} from './access.mjs';
import {competitionProfiles} from './profiles.mjs';
const org='Synthetic Sandbox';
const rules={game:'01',start:301,in:'open',out:'double',cricket:'standard',best:1};
const check=(ok,message)=>{if(!ok)throw Error(message)};
function rejects(fn){try{fn();return false}catch{return true}}
function create(state,{id,draw='singles',format='single',kind='oneoff',names,series='',date='2027-01-01',mode='Tournament',leagueSheet,majorId}){
 const d={id:'draft-'+id,name:'Simulation '+id,mode,kind,draw,seeding:'seeded',format,equipment:'Steel tip',fee:500,added:0,deduction:0,venue:'Synthetic venue',date,startTime:'19:00',series,division:'Training',locationId:null,matchPlan:[{...rules}],...(leagueSheet?{leagueSheet}:{}),...(majorId?{majorId}:{}),registrations:rosterFromText(names,draw,mode),launchedEventId:null};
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
