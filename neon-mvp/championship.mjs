import {buildBracket,settle,ready,entrants,champion,placements,fixtures} from './engine.mjs';
import {seededKnockout} from './championship-seeding.mjs';
import {schedule} from './championship-calendar.mjs';
import {matchList,findMatch,scoreboard,cityBoardAction,correctBracket} from './championship-live.mjs';
const fail=m=>{throw Error(m)}, check=(v,m)=>{if(!v)fail(m)}, sum=a=>a.reduce((n,x)=>n+x,0);
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000000;
const playerRef=v=>typeof v==='string'&&/^nexus:[A-Za-z0-9-]{1,100}$/.test(v);
const copy=v=>structuredClone(v);
const defaults=s=>{for(const e of s.events)if(!Object.hasOwn(e,'host')&&['scheduled','registration'].includes(e.status))e.host=schedule.find(x=>x.id===e.id)?.host??null;return s};
const games=['501 SIDO','Cricket','301 DIDO'];
export const newChampionship=()=>({version:1,year:2027,policy:{fourPlace:'50-30-15-5',smallSlots:1,rounding:'championship',tiebreak:'head-to-head'},events:schedule.map(x=>({...x,status:'scheduled',entries:[],added:null,groups:[],groupMatches:[],bracket:null,third:null,awards:[],paid:{},qualified:[],tiebreaks:[],advance:null,groupCount:null,finalTrophy:0,boardCount:4,liveEdit:false,requests:[]}))});
export function spots(n,policy){return n<4?0:n<8?policy.smallSlots:Math.min(3,Math.floor(n/8));}
export function purse(n,added,policy){
 check(Number.isInteger(n)&&n>=4&&n<=128&&money(added),'Invalid payout inputs');
 const fees=n*1000,cut=n*200,pool=fees-cut+added;
 let split=n<8?[60,40]:n<16?[50,35,15]:policy.fourPlace==='50-30-15-5'?[50,30,15,5]:policy.fourPlace==='50-25-15-10'?[50,25,15,10]:null;
 if(!split)return {fees,cut,pool,amounts:null,remainder:null};
 let amounts=split.map(p=>Math.floor(pool*p/10000)*100); // workbook rounds whole dollars down
 if(n>=16&&policy.fourPlace==='50-30-15-5'&&amounts[3]<1000){
  amounts[3]=1000;const rest=pool-1000;
  amounts=split.slice(0,3).map(p=>Math.floor(rest*p/95/100)*100).concat(1000);
 }
 let remainder=pool-sum(amounts);
 if(policy.rounding==='first'){amounts[0]+=remainder;remainder=0}
 check(remainder>=0,'Payout exceeds purse');
 return {fees,cut,pool,amounts,remainder};
}
export function qualified(s){return new Map(s.events.filter(e=>e.stage==='qualifier'&&['results','complete'].includes(e.status)).flatMap(e=>e.qualified.map(id=>[id,e.entries.find(p=>p.id===id)?.name])))}
// A coupon is a paid $10 entry but collects no cash. Rounding belongs to the
// championship. Treasurer receives net cash, or reimburses the director's deficit.
// Existing cash-only events keep the same ledger balances.
export function qualifierLedger(e,policy){
 const paid=e.entries.filter(p=>p.checked&&p.paid),coupons=paid.filter(p=>p.paymentMethod==='coupon').length;
 const gross=paid.length*1000,credit=coupons*1000,cash=gross-credit,nominalCut=paid.length*200;
 const projections=e.stage==='qualifier'&&paid.length>=4&&e.added!=null?purse(paid.length,e.added,policy):null;
 const actual=['results','complete'].includes(e.status),prizes=actual?sum(e.awards.map(a=>a.cents)):projections?.amounts?sum(projections.amounts):null;
 const rounding=actual?e.roundingHeld??0:projections?.remainder??null;
 const net=prizes===null||e.added==null?null:cash+e.added-prizes;
 return {gross,cash,coupons,credit,nominalCut,prizes,rounding,net,remit:net===null?null:Math.max(0,net),reimbursement:net===null?null:Math.max(0,-net),advanced:e.directorAdvance??0,treasurySettled:!!e.treasurySettled};
}
export function championshipFund(s){return sum(s.events.filter(e=>e.stage==='qualifier'&&e.status==='complete').map(e=>qualifierLedger(e,s.policy).net??0))}
export function matchView(e,m,phase){
 const ids=phase==='groups'?[m.a.id,m.b.id]:phase==='third'?m.ids:entrants(e.bracket,m);
 return {id:m.id,phase,stage:m.stage,round:m.round,group:m.group,ids,legs:m.legs??[],cork:m.live?m.cork??null:null,result:m.result??null,ready:phase==='bracket'?Boolean(ready(e.bracket,m)):!m.result,board:m.board??null,calledAt:m.calledAt??null,live:scoreboard(m,ids),sources:phase==='bracket'?[m.a,m.b]:phase==='third'?(e.bracket.matches.filter(x=>x.stage==='Winners'&&x.round===Math.max(...e.bracket.matches.filter(y=>y.stage==='Winners').map(y=>y.round))-1).map(x=>({kind:'loser',id:x.id}))):null};
}
export function groupRows(e,g){
 const rows=g.ids.map(id=>({id,name:e.entries.find(p=>p.id===id).name,played:0,wins:0,losses:0,legs:0,against:0}));
 for(const m of e.groupMatches.filter(m=>m.group===g.id&&m.result)){
  const a=rows.find(p=>p.id===m.a.id),b=rows.find(p=>p.id===m.b.id);
  for(const p of [a,b]){p.played++;p.legs+=m.legs.filter(id=>id===p.id).length;p.against+=3-m.legs.filter(id=>id===p.id).length;p.wins+=Number(m.result.winner===p.id);p.losses+=Number(m.result.loser===p.id)}
 }
 const t=e.tiebreaks.find(t=>t.group===g.id)?.order??[];
 const h2h=e.groupMatches.filter(m=>m.group===g.id&&m.result);
 for(const row of rows){
  const peers=rows.filter(p=>p.legs===row.legs&&p.id!==row.id).map(p=>p.id);
  row.headToHead=e.tiePolicy==='head-to-head'?sum(h2h.filter(m=>[m.a.id,m.b.id].includes(row.id)&&peers.some(id=>[m.a.id,m.b.id].includes(id))).map(m=>m.legs.filter(id=>id===row.id).length)):0;
 }
 return rows.sort((a,b)=>b.legs-a.legs||b.headToHead-a.headToHead||(t.includes(a.id)&&t.includes(b.id)?t.indexOf(a.id)-t.indexOf(b.id):a.name.localeCompare(b.name)));
}
function randomize(a,rng){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const checked=e=>e.entries.filter(p=>p.checked);
function makeBracket(e,ids,format){
 e.bracket={format,mode:'Tournament',entries:ids.map(id=>({id,name:e.entries.find(p=>p.id===id).name})),matches:buildBracket(ids,format)};settle(e.bracket);e.status='knockout';
}
function matchScore(m,ids,winners,all,rng){
 check(ids.length===2&&ids.every(Boolean)&&!m.result,'Match is not ready or is already recorded');
 check(Array.isArray(winners)&&winners.every(x=>ids.includes(x)),'Select a valid winner for each leg');
 check(all?winners.length===3:winners.length===2&&winners[0]===winners[1]||winners.length===3&&winners[0]!==winners[1],'Round robin plays all three legs; knockout stops at two wins');
 const counts=ids.map(id=>winners.filter(x=>x===id).length),winner=ids[counts[0]>counts[1]?0:1];
 m.legs=[...winners];m.cork??=ids[Math.floor(rng()*2)];m.result={winner,loser:ids.find(x=>x!==winner),legs:counts};
}
function setCork(m,ids,rng){if(!m.result&&ids.every(Boolean)&&!m.cork)m.cork=ids[Math.floor(rng()*2)]}
function updateCorks(e,rng){if(e.bracket)for(const m of e.bracket.matches)if(ready(e.bracket,m))setCork(m,entrants(e.bracket,m),rng);if(e.third)setCork(e.third,e.third.ids,rng)}
function finishMatch(e,m,ids,winners,phase,rng){
 matchScore(m,ids,winners,phase==='groups',rng);
 delete m.tabletHash;delete m.board;delete m.calledAt;
 if(phase==='groups')e.tiebreaks=e.tiebreaks.filter(t=>t.group!==m.group);
 if(phase==='bracket'){
  settle(e.bracket);
  if(e.bracket.format==='single'&&!e.third){
   const rounds=e.bracket.matches.filter(m=>m.stage==='Winners'),last=Math.max(...rounds.map(m=>m.round)),semis=rounds.filter(m=>m.round===last-1);
   if(semis.length===2&&semis.every(m=>m.result?.loser))e.third={id:'third',stage:'Third place',round:1,ids:semis.map(m=>m.result.loser),result:null};
  }
  updateCorks(e,rng);
 }
}
export function requestRegistration(previous,c){
 const s=copy(previous??newChampionship()),e=s.events.find(x=>x.id===c.eventId);
 check(e&&e.status==='registration'&&!e.calendarWarning,'Registration is not open');
 const name=String(c.name??'').trim().replace(/\s+/g,' '),knownId=String(c.knownId??'').trim().toUpperCase();
 check(name.length>=2&&name.length<=100&&/[\p{L}]/u.test(name)&&!/[<>\p{Cc}]/u.test(name),'Enter your full player name');
 check(!knownId||/^NX-[A-Z0-9-]{1,30}$/.test(knownId),'Enter a valid NEXUS ID or leave blank');
 check(typeof c.requestId==='string'&&/^[a-f0-9-]{36}$/i.test(c.requestId),'Invalid registration request');
 if(knownId){const q=qualified(s).has('nexus:'+knownId);check(e.stage==='finals'?q:!q,'Player is not eligible for this event');}
 e.requests??=[];
 check(e.requests.filter(x=>x.status==='pending').length<128,'Registration requests are full; contact the director');
 check(!e.requests.some(x=>x.status==='pending'&&(x.name.toLowerCase()===name.toLowerCase()||knownId&&x.knownId===knownId)),'A matching request already awaits review');
 e.requests.push({id:c.requestId,name,knownId,status:'pending'});return s;
}
function orderedPlacements(e){
 const b=e.bracket;if(!b||!champion(b)||b.matches.some(m=>!m.result))return null;
 const p=placements(b);if(b.format==='single'){
  if(!e.third?.result)return null;
  return [p.find(x=>x.rank===1)?.id,p.find(x=>x.rank===2)?.id,e.third.result.winner,e.third.result.loser];
 }
 return p.sort((a,b)=>a.rank-b.rank).map(x=>x.id);
}
function finalizeEvent(s,e){
 const order=orderedPlacements(e);check(order&&order.length>=4,'Complete every match, including third-place playoff');
 const n=checked(e).length;
 if(e.stage==='qualifier'){
  const p=purse(n,e.added,s.policy),slots=spots(n,s.policy);
  check(p.amounts&&slots!==null&&s.policy.rounding,'Confirm payout and qualification policy before finalizing');
  e.awards=p.amounts.map((cents,i)=>({id:order[i],rank:i+1,cents}));
  e.qualified=order.slice(0,slots);
  e.roundingHeld=p.remainder;
 }else{
  const available=championshipFund(s)+e.added-e.finalTrophy;check(available>=0,'Trophy expense exceeds funds');
  e.awards=[{id:order[0],rank:1,cents:available}];
 }
 e.status='results';
}
export function applyChampionship(previous,c,actor,rng=Math.random){
 const s=defaults(copy(previous??newChampionship()));check(c&&typeof c.action==='string','Invalid command');
 const manage=Boolean(actor.director),own=actor.ref;
 if(c.action==='policy'){
  check(actor.owner,'Only the SCD owner may approve championship policy');
  check(!s.events.some(e=>['groups','knockout','results'].includes(e.status)),'Policy may only change between events');
  if(s.events.some(e=>e.status==='complete'))check(c.fourPlace===s.policy.fourPlace&&c.smallSlots===s.policy.smallSlots&&c.rounding===s.policy.rounding,'Payout and qualification policy is locked after the first completed event; only the future tie policy may change');
  check(['50-30-15-5','50-25-15-10'].includes(c.fourPlace)&&[0,1].includes(c.smallSlots)&&['first','championship'].includes(c.rounding),'Choose each proposed rule and rounding allocation');
  check(['head-to-head','playoff'].includes(c.tiebreak??'head-to-head'),'Select tie policy');s.policy={fourPlace:c.fourPlace,smallSlots:c.smallSlots,rounding:c.rounding,tiebreak:c.tiebreak??'head-to-head'};return s;
 }
 const e=s.events.find(x=>x.id===c.eventId);check(e,'Unknown championship event');
 const qualification=qualified(s),isFinal=e.stage==='finals',entry=e.entries.find(p=>p.id===c.ref);
 if(['assign','release','start-leg','dart','undo-dart','confirm-leg'].includes(c.action)){
  cityBoardAction(e,c,actor,(m,ids,winners,phase)=>finishMatch(e,m,ids,winners,phase,rng));return s;
 }
 if(c.action==='register'||c.action==='withdraw'){
  check(e.status==='registration'&&!e.calendarWarning,'Registration is not open or requires calendar review');
  check(manage||c.ref===own,'Cannot manage another player');
  if(c.action==='withdraw'){check(entry&&!entry.paid&&!entry.checked,'Reverse collection and check-in before withdrawing');e.entries=e.entries.filter(p=>p.id!==c.ref);return s;}
  check(playerRef(c.ref)&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<=160&&!entry,'Select an existing NEXUS player; duplicate entry not allowed');
  check(isFinal?qualification.has(c.ref):!qualification.has(c.ref),'Player is not eligible for this event');
  check(e.entries.length<128,'Event is full');
  e.entries.push({id:c.ref,name:c.name,checked:false,paid:false});return s;
 }
 check(manage,'Tournament director access required');
 switch(c.action){
 case 'open':
  check(!e.calendarWarning,'Resolve linked calendar listing first');
  check(e.status==='scheduled','Event already opened');
  if(isFinal)check(s.events.filter(x=>x.stage==='qualifier').every(x=>['complete','cancelled'].includes(x.status)),'Close every qualifier before opening finals');
  e.status='registration';break;
 case 'cancel':
  check(['scheduled','registration'].includes(e.status)&&!e.entries.some(p=>p.paid)&&!(e.added>0),'Reverse received funds before cancellation');
  e.status='cancelled';break;
 case 'check':
  check(e.status==='registration'&&entry&&typeof c.value==='boolean','Registration is locked or missing');
  check(!c.value|| (isFinal?qualification.has(entry.id):!qualification.has(entry.id)),'Player is no longer eligible');
  check(c.value||!entry.paid,'Reverse payment first');entry.checked=c.value;break;
 case 'payment':
  check(!isFinal&&e.status==='registration'&&entry&&typeof c.value==='boolean'&&(!c.value||entry.checked),'Check in first; payment cannot change after launch');
  check(!c.value||!entry.paid,'Reverse existing payment first');
  if(c.value){const method=c.method??'cash';check(['cash','coupon'].includes(method),'Choose cash or a full $10 entry coupon');entry.paid=true;entry.paymentMethod=method;if(method==='coupon'){check(typeof c.note==='string'&&c.note.trim().length>=1&&c.note.length<=200,'Record the coupon reference or note');entry.couponNote=c.note.trim();}else delete entry.couponNote;}
  else{entry.paid=false;delete entry.paymentMethod;delete entry.couponNote;}break;
 case 'host':
  check(['scheduled','registration','groups','knockout','results'].includes(e.status)&&typeof c.name==='string'&&c.name.trim().length<=100&&!/[<>\p{Cc}]/u.test(c.name),'Enter a host name or leave blank before closing');
  e.host=c.name.trim()||null;break;
 case 'director-advance': {
  check(e.stage==='qualifier'&&e.status==='results'&&typeof c.value==='boolean','Record director funding after finalizing qualifier results');
  const q=qualifierLedger(e,s.policy);check(q.reimbursement>0,'No cash shortfall to cover');
  check(c.value||!e.awards.some(a=>e.paid[a.id]),'Reverse payout records first');e.directorAdvance=c.value?q.reimbursement:0;break;
 }
 case 'treasury-settled': {
  check(e.stage==='qualifier'&&['results','complete'].includes(e.status)&&typeof c.value==='boolean','Treasury settlement is available after results');
  const q=qualifierLedger(e,s.policy);check(q.net!==null&&q.net!==0,'Nothing to remit or reimburse');check(q.reimbursement===0||q.advanced===q.reimbursement,'Confirm director-funded shortage first');check(e.awards.every(a=>a.cents===0||e.paid[a.id]),'Record all prize payouts first');
  e.treasurySettled=c.value;break;
 }
 case 'review-request': {
  const r=e.requests?.find(x=>x.id===c.requestId&&x.status==='pending');check(e.status==='registration'&&r,'Pending registration request not found');
  if(c.accept){
   check(!e.calendarWarning,'Resolve linked calendar listing first');
   check(playerRef(c.ref)&&typeof c.name==='string'&&c.name.trim()&&c.name.length<=160&&!entry,'Link to a unique permanent NEXUS player');
   check(!r.knownId||c.ref==='nexus:'+r.knownId,'Requested NEXUS ID must match the verified player');
   check(isFinal?qualification.has(c.ref):!qualification.has(c.ref),'Player is not eligible for this event');
   check(e.entries.length<128,'Event is full');e.entries.push({id:c.ref,name:c.name,checked:false,paid:false});r.status='accepted';r.ref=c.ref;
  }else r.status='rejected';break;
 }
 case 'boards':
  check(['registration','groups','knockout'].includes(e.status)&&Number.isInteger(c.count)&&c.count>=1&&c.count<=64,'Choose 1–64 boards');
  check(!matchList(e).some(x=>x.m.board>c.count&&!x.m.result),'Release boards outside the new range first');e.boardCount=c.count;e.boardCountConfigured=true;break;
 case 'live-edit':
  check(['registration','groups','knockout','results'].includes(e.status)&&typeof c.enabled==='boolean','Live editing is available during event operations');e.liveEdit=c.enabled;break;
 case 'apply-amendment':
  check(e.liveEdit&&e.pendingAmendment&&['groups','knockout','results'].includes(e.status)&&typeof c.reason==='string'&&c.reason.trim().length>=5,'Enable live editing and record a reason');Object.assign(e,e.pendingAmendment);delete e.pendingAmendment;delete e.calendarWarning;break;
 case 'reopen-results':
  check(e.liveEdit&&e.status==='results'&&!e.treasurySettled&&!e.directorAdvance&&!e.awards.some(a=>e.paid[a.id])&&typeof c.reason==='string'&&c.reason.trim().length>=5,'Reverse actual payout records before reopening results; reason required');
  e.status='knockout';e.awards=[];e.qualified=[];e.paid={};delete e.roundingHeld;break;
 case 'correct-match': {
  check(e.liveEdit&&['groups','knockout'].includes(e.status)&&typeof c.reason==='string'&&c.reason.trim().length>=5&&c.reason.length<=500,'Enable live editing and enter a correction reason');
  const {m,ids,phase}=findMatch(e,c.phase,c.matchId);check(m.result&&!m.result.bye&&!m.result.skip,'Select a played match');
  check(phase==='groups'?e.status==='groups':e.status==='knockout','Finish corrections in the active stage');
  if(phase==='bracket'){
   const invalidated=correctBracket(e,m.id,c.winners,matchScore,rng);check(!invalidated.length||c.cascade===true,'Correction affects downstream played or called matches; confirm invalidation: '+invalidated.join(', '));e.lastCorrection={match:m.id,invalidated,reason:c.reason};updateCorks(e,rng);
  }else{delete m.live;delete m.result;delete m.legs;finishMatch(e,m,ids,c.winners,phase,rng);e.lastCorrection={match:m.id,invalidated:[],reason:c.reason};}
  break;
 }
 case 'sponsor':
  check(e.status==='registration'&&money(c.cents),'Record actual venue/sponsor funds received in cents');
  e.added=c.cents;break;
 case 'trophy':
  check(isFinal&&e.status==='registration'&&money(c.cents),'Enter actual trophy cost in cents');e.finalTrophy=c.cents;break;
 case 'launch': {
  check(!e.calendarWarning,'Resolve linked calendar listing first');
  check(e.status==='registration'&&e.added!==null,'Confirm sponsorship received (including $0) before launch');
  const roster=checked(e);check(roster.length>=4&&roster.length<=128,'Minimum four checked-in players');
  check(roster.every(p=>isFinal?qualification.has(p.id):p.paid&&!qualification.has(p.id))&&!e.entries.some(p=>p.paid&&!p.checked),'Resolve payment or eligibility before launch');
  check(s.policy.fourPlace!==null&&s.policy.smallSlots!==null&&s.policy.rounding!==null,'Owner must confirm payout and qualification rules');
  check(!s.events.some(x=>x.id!==e.id&&['groups','knockout','results'].includes(x.status)),'Complete the active championship event first');
  if(isFinal)check(championshipFund(s)+e.added>=e.finalTrophy,'Insufficient funds for trophy');
  const ids=randomize(roster.map(p=>p.id),rng);
  if(ids.length<8){makeBracket(e,ids,'double');updateCorks(e,rng);}
  else{
   const groupCount=c.groupCount,advance=c.advance;check(Number.isInteger(groupCount)&&groupCount>=2&&groupCount<=Math.floor(ids.length/2)&&Number.isInteger(advance)&&advance>=1&&groupCount*advance>=4&&advance<=Math.floor(ids.length/groupCount),'Choose balanced groups with at least four knockout players');
   e.groupCount=groupCount;e.advance=advance;e.tiePolicy=s.policy.tiebreak;
   e.groups=Array.from({length:groupCount},(_,i)=>({id:'G'+(i+1),ids:ids.filter((_,j)=>j%groupCount===i)}));
   e.groupMatches=e.groups.flatMap(g=>fixtures(g.ids).map(m=>({...m,id:g.id+'-'+m.id,group:g.id,cork:[m.a.id,m.b.id][Math.floor(rng()*2)]})));
   e.status='groups';
  }
  break;
 }
 case 'score': {
  check(['groups','knockout'].includes(e.status),'Event is not in progress');
  const phase=c.phase;let m,ids;
  if(phase==='groups'){check(e.status==='groups','Group stage is locked');m=e.groupMatches.find(x=>x.id===c.matchId);check(m,'Unknown group match');ids=[m.a.id,m.b.id];}
  else if(phase==='third'){m=e.third;check(e.status==='knockout'&&m&&m.id===c.matchId,'Third-place match unavailable');ids=m.ids;}
  else {check(phase==='bracket'&&e.status==='knockout','Knockout stage unavailable');m=e.bracket.matches.find(x=>x.id===c.matchId);check(m&&ready(e.bracket,m),'Match not ready');ids=entrants(e.bracket,m);}
  check(!m.live||e.liveEdit&&typeof c.reason==='string'&&c.reason.trim().length>=5,'Use tablet scoring or enable live editing and record manual override reason');
  delete m.live;finishMatch(e,m,ids,c.winners,phase,rng);
  break;
 }
 case 'correct-group':
  check(e.liveEdit&&e.status==='groups','Enable live editing before group correction');
  {const m=e.groupMatches.find(x=>x.id===c.matchId);check(m?.result&&typeof c.reason==='string'&&c.reason.trim().length>=5&&c.reason.length<=500,'Record correction reason');m.result=null;delete m.legs;delete m.live;matchScore(m,[m.a.id,m.b.id],c.winners,true,rng);e.tiebreaks=e.tiebreaks.filter(t=>t.group!==m.group);}break;
 case 'tiebreak': {
  check(e.status==='groups'&&e.groupMatches.every(m=>m.result),'Finish all group matches first');
  const g=e.groups.find(g=>g.id===c.group);check(g&&Array.isArray(c.order)&&c.order.length===g.ids.length&&new Set(c.order).size===g.ids.length&&c.order.every(id=>g.ids.includes(id))&&typeof c.reason==='string'&&c.reason.trim().length>=5&&c.reason.length<=500,'Record actual playoff outcome/order and reason');
  const rows=groupRows(e,g),rank=new Map(rows.map(r=>[r.id,r]));check(c.order.every((id,i)=>i===0||rank.get(c.order[i-1]).legs>rank.get(id).legs||(rank.get(c.order[i-1]).legs===rank.get(id).legs&&rank.get(c.order[i-1]).headToHead>=rank.get(id).headToHead)),'Tiebreak cannot override leg wins or head-to-head');
  e.tiebreaks=e.tiebreaks.filter(t=>t.group!==g.id);e.tiebreaks.push({group:g.id,order:c.order,reason:c.reason});break;
 }
 case 'knockout': {
  check(e.status==='groups'&&e.groupMatches.every(m=>m.result),'Finish group play before creating knockout');
  const ranked=e.groups.map(g=>{const r=groupRows(e,g);check(!(r[e.advance-1]?.legs===r[e.advance]?.legs&&r[e.advance-1]?.headToHead===r[e.advance]?.headToHead&&!e.tiebreaks.some(t=>t.group===g.id)),'Record tiebreak at the advancement cutoff in '+g.id);return r.slice(0,e.advance);});
  const ids=seededKnockout(ranked,e.advance);
  makeBracket(e,ids,'single');updateCorks(e,rng);break;
 }
 case 'results':
  check(e.status==='knockout','Complete knockout before recording results');finalizeEvent(s,e);break;
 case 'pay': {
  check(e.status==='results'&&e.awards.some(a=>a.id===c.ref&&a.cents>0)&&typeof c.value==='boolean','No unsettled award for this player');
  if(e.stage==='qualifier'&&c.value){const q=qualifierLedger(e,s.policy);check(q.reimbursement===0||q.advanced===q.reimbursement,'Record director-funded cash shortfall before paying awards');}
  check(c.value||!e.treasurySettled,'Reverse treasury settlement first');e.paid[c.ref]=c.value;break;
 }
 case 'close':
  check(e.status==='results'&&e.awards.every(a=>a.cents===0||e.paid[a.id]),'Record every payout as paid before closing');
  if(e.stage==='qualifier'){const q=qualifierLedger(e,s.policy);check(q.reimbursement===0||q.advanced===q.reimbursement,'Record director-funded cash shortfall first');}
  e.status='complete';break;
 default: fail('Unknown championship command');
 }
 return s;
}
export function championshipView(s,actor){
 const state=defaults(copy(s??newChampionship())),q=qualified(state),fund=championshipFund(state);
 const stats=new Map();for(const e of state.events){
  if(e.stage!=='qualifier')continue;
  for(const p of e.entries.filter(p=>p.checked&&['groups','knockout','results','complete'].includes(e.status))){
   if(!stats.has(p.id))stats.set(p.id,{id:p.id,name:p.name,events:0,wins:0,losses:0,legsWon:0,legsLost:0});
   stats.get(p.id).events++;
  }
  for(const m of [...e.groupMatches,...(e.bracket?.matches??[]),...(e.third?[e.third]:[])])if(m.result?.winner&&m.result?.loser&&m.legs){
   for(const id of [m.result.winner,m.result.loser]){const p=stats.get(id);if(!p)continue;p.wins+=Number(m.result.winner===id);p.losses+=Number(m.result.loser===id);p.legsWon+=m.legs.filter(x=>x===id).length;p.legsLost+=m.legs.filter(x=>x!==id).length;}
  }
 }
 return {statistics:[...stats.values()].sort((a,b)=>b.wins-a.wins||b.legsWon-a.legsWon||a.name.localeCompare(b.name)),policy:state.policy,year:state.year,qualified:[...q].map(([id,name])=>({id,name})),fund,own:actor.ref,director:actor.director,owner:actor.owner,events:state.events.map(e=>{
 const n=checked(e).length,active=['groups','knockout','results','complete'].includes(e.status),paid=e.entries.filter(p=>p.checked&&p.paid).length;
 const ledger=e.stage==='qualifier'?qualifierLedger(e,state.policy):null;const p=e.stage==='qualifier'&&n>=4&&e.added!==null?purse(n,e.added,state.policy):null;
 const matches=[...e.groupMatches.map(m=>matchView(e,m,'groups')),...(e.bracket?.matches??[]).map(m=>matchView(e,m,'bracket')),...(e.third?[matchView(e,e.third,'third')]:[])];
 return {id:e.id,number:e.number,stage:e.stage,date:e.date,time:e.time,venue:e.venue,venueId:e.venueId,promised:e.promised,status:e.status,calendarWarning:e.calendarWarning??null,pendingAmendment:actor.director?e.pendingAmendment??null:null,boardCount:e.boardCount??4,liveEdit:!!e.liveEdit,lastCorrection:actor.director?e.lastCorrection??null:null,requests:actor.director?e.requests??[]:[],registered:e.entries.length,checked:n,slots:e.stage==='qualifier'?spots(n,state.policy):null,
 entries:e.entries.map(p=>actor.director||p.id===actor.ref?{...p}:{id:p.id,name:p.name,checked:p.checked}),
 groups:e.groups.map(g=>({...g,rows:groupRows(e,g),tie:e.tiebreaks.find(t=>t.group===g.id)??null})),matches,
 advance:e.advance,groupCount:e.groupCount,champion:e.bracket?champion(e.bracket):null,qualified:e.qualified,awards:e.awards.map(a=>actor.director?{...a,paid:!!e.paid[a.id]}:a),
 ...(actor.director?{host:e.host??null,added:e.added,fees:ledger?.cash??paid*1000,cut:ledger?.nominalCut??paid*200,ledger,payout:p,roundingHeld:e.roundingHeld??0,finalTrophy:e.finalTrophy}:{}),active};
 })};
}

export function publicChampionshipView(state){
 const v=championshipView(state,{director:false,owner:false});
 return {year:v.year,qualified:v.qualified.map(x=>x.name),events:v.events.map(e=>{
  const names=new Map(e.entries.map(p=>[p.id,p.name]));
  return {id:e.id,number:e.number,stage:e.stage,date:e.date,time:e.time,venue:e.venue,status:e.status,registrationOpen:e.status==='registration'&&!e.calendarWarning,registered:e.registered,checked:e.checked,slots:e.slots,calendarWarning:e.calendarWarning,
   groups:e.groups.map(g=>({id:g.id,rows:g.rows.map(({id,...r})=>r)})),matches:e.matches.map(m=>({id:m.id,phase:m.phase,stage:m.stage,round:m.round,group:m.group,players:m.ids.map(id=>names.get(id)??'TBD'),board:m.board,result:m.result?{winner:names.get(m.result.winner)??null,bye:!!m.result.bye,skip:!!m.result.skip,legs:m.result.legs}:null,sources:m.sources?.map(x=>x?.kind==='entry'?null:x)??null,live:m.live?{game:m.live.game,winners:m.live.winners.map(id=>names.get(id)),turn:names.get(m.live.turn),remaining:m.live.remaining,marks:m.live.marks,points:m.live.points,targets:m.live.targets,winner:names.get(m.live.winner)}:null})),
   awards:e.awards.map(a=>({rank:a.rank,name:names.get(a.id),cents:a.cents})),qualified:e.qualified.map(id=>names.get(id)),champion:names.get(e.champion)??null};
 })};
}
