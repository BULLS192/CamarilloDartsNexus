// Independent in-memory training workspace; never accepts production data or calls an API.
import {blankWorkspace} from './access.mjs';
import {rosterFromText,selectRegistrations,makeEntries} from './director.mjs';
import {buildBracket,fixtures,settle,ready,entrants,entry,name,champion,placements,standings,checkout,addVisit,TARGETS} from './engine.mjs';
import {applyMatchCommand,commandVersion} from './match-commands.mjs';
import {nextThrower} from './league.mjs';
export const skillLevels={beginner:{hit:.32,spread:.45},intermediate:{hit:.49,spread:.29},advanced:{hit:.66,spread:.17},expert:{hit:.81,spread:.08}};
const assert=(x,m)=>{if(!x)throw Error(m)};
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const miss={n:0,m:0};
function random(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
function shuffle(s,x){let a=[...x];for(let i=a.length-1;i>0;i--){const j=Math.floor(random(s)*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function newSimulation(config={}){
 const c={count:16,format:'single',draw:'singles',game:'501',best:3,boards:4,skill:'mixed',consistency:'normal',seed:2027,...config};
 assert(['single','double','league'].includes(c.format)&&['singles','blind','blind3'].includes(c.draw)&&['301','501','cricket'].includes(c.game)&&[1,3,5].includes(c.best)&&integer(c.boards,1,32)&&integer(c.seed,0,4294967295)&&['mixed',...Object.keys(skillLevels)].includes(c.skill)&&['steady','normal','volatile'].includes(c.consistency),'Invalid simulation configuration');
 const league=c.format==='league',size=league?5:c.draw==='blind'?2:c.draw==='blind3'?3:1;
 assert(integer(c.count,league?2:2*size,league?16:Math.min(128*size,128))&&(league||c.count%size===0),'Invalid player/team count for this format.');
 const org='NEXUS Training Sandbox',w=blankWorkspace(org,league?'League':'Tournament'),s={config:c,state:w,rng:c.seed>>>0,skills:{},steps:0,visits:0,manual:null,last:'Competition created',done:false};
 w.boards[org]=Array.from({length:c.boards},(_,i)=>i+1);
 const player=i=>'Practice '+String(i+1).padStart(3,'0'),levels=Object.keys(skillLevels);
 const roster=league?Array.from({length:c.count},(_,i)=>'Training Team '+(i+1)+' | '+Array.from({length:5},(_,j)=>player(i*5+j)).join(', ')).join('\n'):Array.from({length:c.count},(_,i)=>player(i)).join('\n');
 const r={game:c.game==='cricket'?'cricket':'01',start:c.game==='301'?301:501,in:'open',out:'double',cricket:'standard',best:c.best};
 const draft={id:'practice-draft',name:'Training '+(league?'league':'tournament'),mode:w.mode,kind:league?'league':'oneoff',draw:league?'fixed':c.draw,seeding:'random',format:league?'roundrobin':c.format,equipment:'Steel tip',fee:0,added:0,deduction:0,matchPlan:[r],venue:'Fictional training venue',date:'2027-01-01',startTime:'19:00',series:'',division:'Training',locationId:null,registrations:rosterFromText(roster,league?'fixed':c.draw,w.mode),launchedEventId:null,...(league?{leagueSheet:{playAll:false,winPoints:3,lineupSizes:[2],roundIntervalDays:7}}:{})};
 draft.registrations.forEach(r=>r.checked=true);
 let n=0;const entries=makeEntries(selectRegistrations(draft),draft.draw,draft.seeding,()=> 'P'+(++n),x=>shuffle(s,x));
 for(const p of entries.flatMap(x=>x.members))s.skills[p]={level:c.skill==='mixed'?levels[Math.floor(random(s)*levels.length)]:c.skill,consistency:c.consistency};
 const {id,registrations,launchedEventId,...cfg}=draft,e={...cfg,id:'practice-event',draftId:id,org,rules:r,entries,paid:[],matches:league?fixtures(entries.map(x=>x.id)):buildBracket(entries.map(x=>x.id),c.format)};
 settle(e);draft.launchedEventId=e.id;w.drafts=[draft];w.events=[e];w.selected=e.id;return s;
}
export const simEvent=s=>s.state.events[0];
export function setSkill(s,player,level,consistency){assert(s.steps===0&&Object.hasOwn(s.skills,player)&&Object.hasOwn(skillLevels,level)&&['steady','normal','volatile'].includes(consistency),'Skills can only be edited before play begins.');s.skills[player]={level,consistency};}
function aim(g,p){const l=g.leg,r=g.rules;if(r.game==='01'){const remaining=l.remaining[p];if(remaining<=170){for(let k=1;k<=3;k++){const route=checkout(remaining,k,r.out);if(route)return route[0];}}return remaining<60?{n:remaining%2?1:Math.max(1,Math.min(20,Math.floor((remaining-2)/2))),m:remaining%2?1:2}:{n:20,m:3};}
 const own=l.marks[p],opp=l.marks[1-p],behind=l.points[p]<l.points[1-p];
 const scoreTarget=TARGETS.findIndex((_,i)=>own[i]===3&&opp[i]<3);let i=behind&&scoreTarget>=0?scoreTarget:own.findIndex(n=>n<3);if(i<0)i=scoreTarget;if(i<0)return miss;const n=TARGETS[i];return {n,m:n===25?2:3};
}
function actual(s,target,profile){if(!target.n)return miss;const skill=skillLevels[profile.level],variance=profile.consistency==='steady'?.03:profile.consistency==='volatile'?.24:.12;const hit=Math.max(.12,Math.min(.95,skill.hit+(random(s)-.5)*variance*2));const r=random(s);
 if(r<hit)return target;
 if(r<hit+(1-hit)*.57&&target.m>1)return {n:target.n,m:1};
 if(r>1-skill.spread*.22)return miss;
 const adjacent=target.n===25?20:Math.max(1,Math.min(20,target.n+(random(s)<.5?-1:1)));
 return {n:adjacent,m:1};
}
// Derive each next dart from a temporary leg projection; only the actual engine commits a visit.
function shot(s,e,m){const g=m.game,p=g.leg.turn,player=nextThrower(e,m,p),profile=s.skills[player]??{level:'intermediate',consistency:'normal'},darts=[];let working=structuredClone(g.leg);
 for(let i=0;i<3;i++){
  const target=aim({...g,leg:working},p),d=actual(s,target,profile);darts.push(d);
  const probe={rules:g.rules,leg:structuredClone(g.leg),legs:[...g.legs],history:[],winner:g.winner};
  try{const result=addVisit(probe,{darts});if(result.bust||result.won||darts.length===3)return {darts};}catch(err){if(!String(err.message).includes('non-finishing visit'))throw err;}
  if(g.rules.game==='01')working.remaining[p]-=d.n*d.m;
  else {const j=TARGETS.indexOf(d.n);if(j>=0){const add=Math.min(3-working.marks[p][j],d.m);working.marks[p][j]+=add;if(working.marks[1-p][j]<3)working.points[p]+=(d.m-add)*d.n;}}
 }
 return {darts};
}
function command(s,m,action,input,expectedVersion=commandVersion(m)){const e=simEvent(s),r=applyMatchCommand(s.state,{eventId:e.id,matchId:m.id,action,expectedVersion,...(input?{input}:{})});s.steps++;if(action==='visit')s.visits++;s.last=m.id+' · '+r.message;s.done=e.matches.every(x=>x.result);return r;}
export function simStep(s){if(s.done)return false;const e=simEvent(s);let changed=false;
 // Fill free boards in fixture/bracket order, without calling an occupied player twice.
 const occupied=new Set(e.matches.filter(m=>m.board&&!m.result).flatMap(m=>entrants(e,m).flatMap(id=>entry(e,id)?.members??[])));
 let free=s.config.boards-e.matches.filter(m=>m.board&&!m.result).length;
 for(const m of e.matches){if(!free)break;if(!ready(e,m)||m.board)continue;const people=entrants(e,m).flatMap(id=>entry(e,id).members);if(people.some(p=>occupied.has(p)))continue;command(s,m,'start',e.leagueSheet?{lineup:[[[0,1],[0,1]]]}:undefined);people.forEach(p=>occupied.add(p));free--;changed=true;}
 for(const m of e.matches.filter(m=>m.board&&!m.result&&m.id!==s.manual)){
  if(m.game.winner!==null)command(s,m,'confirm');else{assert(m.game.history.length<2500,'Match exceeded visit safety limit');command(s,m,'visit',shot(s,e,m));}changed=true;
 }
 s.done=e.matches.every(m=>m.result);if(!changed&&!s.done&&!s.manual)throw Error('Simulation stalled with unresolved matches');return changed;
}
export function takeOver(s,id){const m=simEvent(s).matches.find(x=>x.id===id);assert(m?.board&&m.game&&!m.result,'Choose an active board.');s.manual=id;}
export function releaseManual(s){s.manual=null;}
export function manualCommand(s,action,input,expectedVersion){const m=simEvent(s).matches.find(x=>x.id===s.manual);assert(m?.board&&m.game&&!m.result&&['visit','undo','confirm'].includes(action),'Select an active practice match.');const r=command(s,m,action,input,expectedVersion??commandVersion(m));if(m.result)s.manual=null;return r;}
export function parsePracticeDarts(text){const tokens=String(text).trim().toUpperCase().split(/[ ,]+/).filter(Boolean);assert(tokens.length>=1&&tokens.length<=3,'Enter one to three darts.');return tokens.map(t=>{if(t==='MISS'||t==='0')return miss;if(t==='BULL'||t==='DB')return {n:25,m:2};if(t==='25'||t==='SB')return {n:25,m:1};const m=/^([SDT])([1-9]|1[0-9]|20)$/.exec(t);assert(m,'Use S20, D20, T20, 25, BULL or MISS.');return {n:Number(m[2]),m:{S:1,D:2,T:3}[m[1]]};});}
export function simSummary(s){const e=simEvent(s),played=e.matches.filter(m=>m.result&&!m.result.bye&&!m.result.skip),wins=champion(e);return {done:s.done,entries:e.entries.length,completed:played.length,active:e.matches.filter(m=>m.board&&!m.result).length,waiting:e.matches.filter(m=>!m.result&&!m.board).length,visits:s.visits,champion:wins?name(e,wins):null,standings:e.mode==='League'?standings(e):[],placements:wins?placements(e):[]};}
export function runStressCase(index){const format=index%3===0?'league':index%3===1?'single':'double',draw=format==='league'?'singles':index%4===0?'blind':'singles',count=format==='league'?4:8;const s=newSimulation({format,draw,count,game:index%5===0?'cricket':'301',best:1,boards:4,seed:2027+index});let ticks=0;while(!s.done){simStep(s);assert(++ticks<10000,'Stress test exceeded tick limit');}const e=simEvent(s),summary=simSummary(s);assert(e.matches.every(m=>m.result)&&summary.active===0,'Unsettled match or board');if(format==='league')assert(summary.completed===count*(count-1)/2&&summary.standings.reduce((n,r)=>n+r.played,0)===2*summary.completed,'League totals mismatch');else assert(summary.champion&&summary.placements.length===e.entries.length&&new Set(summary.placements.map(x=>x.id)).size===e.entries.length,'Bracket placements mismatch');return {index,format,draw,game:s.config.game,seed:s.config.seed,matches:summary.completed,visits:s.visits};}
