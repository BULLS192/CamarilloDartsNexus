// Shared competition engine. No browser, database or organization dependencies.
const clone=x=>JSON.parse(JSON.stringify(x)),sum=a=>a.reduce((s,x)=>s+x,0);function fail(m){throw Error(m)}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}function seedOrder(n){let a=[1,2];for(let s=4;s<=n;s*=2)a=a.flatMap(x=>[x,s+1-x]);return a}
const source=(kind,id)=>({kind,id});function buildBracket(ids,format){if(!['single','double'].includes(format)||new Set(ids).size!==ids.length)fail('Invalid bracket format or duplicate entries.');if(ids.length<2||ids.length>128)fail('Use 2–128 entries.');let size=2;while(size<ids.length)size*=2;let nodes=[],wins=[],losers=[],n=0;const add=(stage,round,a,b)=>{const m={id:'M'+(++n),stage,round,a,b,result:null,game:null};nodes.push(m);return m};const W=m=>source('winner',m.id),L=m=>source('loser',m.id);let slots=seedOrder(size).map(i=>ids[i-1]?source('entry',ids[i-1]):null);for(let r=1;slots.length>1;r++){let round=[];for(let i=0;i<slots.length;i+=2)round.push(add('Winners',r,slots[i],slots[i+1]));wins.push(round);slots=round.map(W)}if(format==='double'){let k=wins.length,wr=wins[0],surv=[];if(k===1){surv=[L(wr[0])]}else{for(let i=0;i<wr.length;i+=2)surv.push(W(add('Losers',1,L(wr[i]),L(wr[i+1]))));let lr=1;for(let r=1;r<k-1;r++){lr++;let inject=surv.map((s,i)=>W(add('Losers',lr,s,L(wins[r][i^1]||wins[r][i]))));let next=[];lr++;for(let i=0;i<inject.length;i+=2)next.push(W(add('Losers',lr,inject[i],inject[i+1])));surv=next}surv=[W(add('Losers',lr+1,surv[0],L(wins.at(-1)[0])))];}let gf=add('Final',1,W(wins.at(-1)[0]),surv[0]);add('Reset',1,W(gf),L(gf));}return nodes}
function resolve(e,s){if(!s)return {ready:true,id:null};if(s.kind==='entry')return {ready:true,id:s.id};let m=e.matches.find(x=>x.id===s.id);return m?.result?{ready:true,id:s.kind==='loser'&&(m.result.walkover==='event_withdrawal'||m.result.concession==='event_withdrawal')?null:m.result[s.kind]??null}:{ready:false,id:null}}
function settle(e){for(let m of e.matches){if(m.result)continue;if(m.stage==='Reset'){let gf=e.matches.find(x=>x.stage==='Final');if(!gf.result)continue;if(gf.result.winner===resolve(e,gf.a).id){m.result={winner:null,loser:null,skip:true};continue}}let a=resolve(e,m.a),b=resolve(e,m.b);if(a.ready&&b.ready&&(!a.id||!b.id)){m.result={winner:a.id||b.id,loser:null,bye:true}}}}
function sides(e,m){return [resolve(e,m.a),resolve(e,m.b)]}function ready(e,m){let [a,b]=sides(e,m);return !m.result&&a.ready&&b.ready&&a.id&&b.id&&a.id!==b.id}function champion(e){if(e.mode==='League')return null;let m=e.format==='double'?(e.matches.find(x=>x.stage==='Reset')?.result?.skip?e.matches.find(x=>x.stage==='Final'):e.matches.find(x=>x.stage==='Reset')):e.matches.filter(x=>x.stage==='Winners').at(-1);return m?.result?.winner||null}function entry(e,id){return e.entries.find(x=>x.id===id)}function name(e,id){return entry(e,id)?.name||'TBD'}function entrants(e,m){return sides(e,m).map(x=>x.id)}
function fixtures(ids){let a=[...ids];if(a.length%2)a.push(null);let out=[],n=0;for(let r=1;r<a.length;r++){for(let i=0;i<a.length/2;i++){let x=a[i],y=a[a.length-1-i];if(x&&y)out.push({id:'M'+(++n),stage:'Fixtures',round:r,a:source('entry',r%2?x:y),b:source('entry',r%2?y:x),result:null,game:null})}a=[a[0],a.at(-1),...a.slice(1,-1)]}return out}
const DARTS=[0,25,50,...Array.from({length:20},(_,i)=>i+1).flatMap(x=>[x,x*2,x*3])];const DART_LIST=[{n:0,m:0},{n:25,m:1},{n:25,m:2},...Array.from({length:20},(_,i)=>i+1).flatMap(n=>[1,2,3].map(m=>({n,m})))];const value=d=>d.n*d.m;function validDart(d){return DART_LIST.some(x=>x.n===d.n&&x.m===d.m)}function isIn(d,rule){return rule==='open'||d.m===2||(rule==='master'&&d.m===3)}function isOut(d,rule){return rule==='open'||d.m===2||(rule==='master'&&d.m===3)}const possibleTotals=[new Set([0])];for(let i=1;i<=3;i++)possibleTotals.push(new Set([...possibleTotals[i-1]].flatMap(x=>DARTS.map(y=>x+y))));function possibleTotal(n,k=3){return Number.isInteger(n)&&Number.isInteger(k)&&k>=1&&k<=3&&possibleTotals[k].has(n)}function checkout(n,k,rule){if(n<=0||k<1)return null;for(let last of DART_LIST.filter(d=>value(d)>0&&isOut(d,rule))){let rem=n-value(last);if(k===1&&rem===0)return [last];if(k===2){let a=DART_LIST.find(d=>value(d)===rem);if(a)return[a,last]}if(k===3){for(let a of DART_LIST){let b=DART_LIST.find(d=>value(d)===rem-value(a));if(b)return[a,b,last]}}}return null}function dartLabel(d){return d.m===0?'Miss':d.n===25?(d.m===2?'Bull':'25'):(d.m===2?'D':d.m===3?'T':'S')+d.n}
const TARGETS=[20,19,18,17,16,15,25];function validateRules(r){if(!['01','cricket'].includes(r.game)||!['open','double','master'].includes(r.in)||!['open','double','master'].includes(r.out)||!['standard','cut','noscore'].includes(r.cricket)||!Number.isInteger(r.start)||r.start<2||r.start>1001||![1,3,5,7,9].includes(r.best))fail('Invalid match rules.');if(r.startBySide!==undefined&&!(r.game==='01'&&Array.isArray(r.startBySide)&&r.startBySide.length===2&&r.startBySide.every(n=>Number.isInteger(n)&&n>=2&&n<=r.start)))fail('Invalid starting score handicap.');return r}function newLeg(r,first){return{turn:first,remaining:r.startBySide?[...r.startBySide]:[r.start,r.start],opened:[r.in==='open',r.in==='open'],marks:[Array(7).fill(0),Array(7).fill(0)],points:[0,0],darts:[0,0],scored:[0,0],winner:null}}function newGame(r){validateRules(r);return{rules:clone(r),legs:[0,0],history:[],leg:newLeg(r,0),winner:null}}function applyVisit(g,input){if(!input||typeof input!=='object')fail('Invalid visit.');if(g.winner!==null)fail('Match finished.');const r=g.rules,l=g.leg,p=l.turn,o=1-p;let ds=input.darts||null,used=input.used??3;if(ds){if(ds.length<1||ds.length>3||!ds.every(validDart))fail('Enter one to three legal darts.');used=ds.length}else if(!Number.isInteger(used)||used<1||used>3)fail('Invalid darts used.');let scored=0,bust=false,won=false,actual=used;
if(input.bust===true){if(r.game!=='01'||ds||input.total!==undefined||!l.opened[p]||!canBust(l.remaining[p],used,r.out))fail('No legal bust with that dart count. Use segment entry if not opened.');l.darts[p]+=used;l.turn=o;return {player:p,scored:0,bust:true,won:false,used};}
if(input.bust!==undefined)fail('Invalid bust flag.');
if(r.game==='01'){let rem=l.remaining[p],open=l.opened[p];if(ds){for(let i=0;i<ds.length;i++){let d=ds[i];if(!open){if(!isIn(d,r.in))continue;open=true}rem-=value(d);if(rem<0||(r.out!=='open'&&rem===1)||(rem===0&&!isOut(d,r.out))){bust=true;actual=i+1;break}if(rem===0){won=true;actual=i+1;break}}if(actual!==ds.length)fail('Remove darts after a bust or checkout.');if(!bust){scored=l.remaining[p]-rem;l.remaining[p]=rem;l.opened[p]=open}else{l.opened[p]=l.opened[p]}}else{if(!l.opened[p])fail('Use dart input until the opening double/master is recorded.');let n=input.total;if(!possibleTotal(n,used))fail('Impossible visit total.');rem-=n;if(rem<0||(r.out!=='open'&&rem===1))bust=true;else if(rem===0){if(!checkout(n,used,r.out))fail('No legal checkout with that dart count. Record actual darts or a bust.');won=true}if(!bust){scored=n;l.remaining[p]=rem}}}else{if(!ds)fail('Cricket needs dart input.');for(let i=0;i<ds.length;i++){let d=ds[i],t=TARGETS.indexOf(d.n);if(t<0)continue;let before=l.marks[p][t],added=Math.min(3-before,d.m),extra=d.m-added;l.marks[p][t]+=added;scored+=added+(l.marks[o][t]<3&&r.cricket!=='noscore'?extra:0);if(extra&&l.marks[o][t]<3&&r.cricket!=='noscore'){let pts=extra*d.n;l.points[r.cricket==='cut'?o:p]+=pts}let closed=l.marks[p].every(x=>x===3);if(closed&&(r.cricket==='noscore'||(r.cricket==='cut'?l.points[p]<=l.points[o]:l.points[p]>=l.points[o]))){won=true;actual=i+1;break}}if(actual!==ds.length)fail('Remove darts after the winning dart.');}if(!won&&!bust&&used!==3)fail('A non-finishing visit must record all three darts (use Miss).');l.darts[p]+=actual;l.scored[p]+=scored;if(won){l.winner=p;g.legs[p]++;if(g.legs[p]>=Math.ceil(r.best/2))g.winner=p;else g.leg=newLeg(r,(sum(g.legs))%2)}else l.turn=o;return{player:p,scored,bust,won,used:actual}}function addVisit(g,input){const before=clone({leg:g.leg,legs:g.legs,winner:g.winner}),copy={rules:g.rules,...clone(before)};let result=applyVisit(copy,input);g.leg=copy.leg;g.legs=copy.legs;g.winner=copy.winner;g.history.push({before,input:clone(input),result});return result}function undoVisit(g){let h=g.history.pop();if(h){g.leg=h.before.leg;g.legs=h.before.legs;g.winner=h.before.winner}}function avg(g,p){let h=g.history.filter(x=>x.result.player===p),d=sum(h.map(x=>x.result.used));return d?(sum(h.map(x=>x.result.scored))*3/d).toFixed(2):'—'}
export function matchRules(e){const plan=e.matchPlan;if(plan===undefined)return [validateRules(e.rules)];if(!Array.isArray(plan)||![1,3,5,7,9].includes(plan.length))fail('Choose 1, 3, 5, 7 or 9 sets.');return plan.map(validateRules)}
export function setScore(m){let score=[0,0];for(const g of [...(m.completedGames||[]),...(m.game?.winner!=null?[m.game]:[])])if(g.winner===0||g.winner===1)score[g.winner]++;return score}
export function effectiveRules(e,m,index){const r=matchRules(e)[index],h=m.handicaps?.[index];return h?{...r,startBySide:[...h]}:r;}
export function startMatch(e,m){if(!ready(e,m))fail('Match is not ready.');if(!m.game)m.game=newGame(effectiveRules(e,m,0));return m.game}
function finalize(e,m){
 if(!ready(e,m)||m.game?.winner==null)fail('Match is not complete.');
 let ids=entrants(e,m),plan=matchRules(e),p=m.game.winner;
 if(plan.length===1){m.result={winner:ids[p],loser:ids[1-p],legs:[...m.game.legs]};}
 else{
  const score=setScore(m),target=Math.ceil(plan.length/2);
  if(e.leagueSheet?.playAll?(m.completedGames??[]).length+1<plan.length:score[p]<target){m.completedGames??=[];m.completedGames.push(m.game);if(m.completedGames.length>=plan.length)fail('Invalid set sequence.');m.game=newGame(effectiveRules(e,m,m.completedGames.length));return false;}
  const games=[...(m.completedGames||[]),m.game],legs=games.reduce((a,g)=>[a[0]+g.legs[0],a[1]+g.legs[1]],[0,0]);
  p=score[0]>score[1]?0:1;m.result={winner:ids[p],loser:ids[1-p],legs,sets:score};
 }
 delete m.board;settle(e);return true;
}
function standings(e){let rows=e.entries.map(x=>({id:x.id,name:x.name,played:0,wins:0,losses:0,legsFor:0,legsAgainst:0,points:0}));for(let m of e.matches){if(!m.result||m.result.bye||m.result.skip)continue;let w=rows.find(x=>x.id===m.result.winner),l=rows.find(x=>x.id===m.result.loser);if(!w||!l)continue;w.played++;l.played++;w.wins++;l.losses++;w.points+=e.leagueSheet?.winPoints??2;let ids=entrants(e,m),wl=m.result.legs||[0,0];let wi=ids.indexOf(w.id);w.legsFor+=wl[wi];w.legsAgainst+=wl[1-wi];l.legsFor+=wl[1-wi];l.legsAgainst+=wl[wi]}return rows.sort((a,b)=>b.points-a.points||(b.legsFor-b.legsAgainst)-(a.legsFor-a.legsAgainst)||a.name.localeCompare(b.name))}
function placements(e){let c=champion(e);if(!c)return [];let played=e.matches.filter(m=>m.result&&!m.result.bye&&!m.result.skip),eliminated=new Set(),groups=[[c]];for(let m of played.slice().reverse()){let id=m.result.loser;if(id===c||eliminated.has(id))continue;if(e.format==='double'&&played.filter(x=>x.result.loser===id).length<2&&m.result.walkover!=='event_withdrawal'&&m.result.concession!=='event_withdrawal')continue;eliminated.add(id);let key=m.stage+'-'+m.round;let g=groups.find(x=>x.key===key);if(!g){g=[];g.key=key;groups.push(g)}g.push(id)}let rank=1;return groups.flatMap(g=>{let r=rank;rank+=g.length;return g.map(id=>({id,rank:r}))})}

export {resolve,sides,shuffle,buildBracket,settle,ready,champion,entry,name,entrants,fixtures,value,checkout,dartLabel,TARGETS,validateRules,newGame,addVisit,undoVisit,avg,finalize,standings,placements};

export function payouts(e){
 const count=sum(e.entries.map(x=>x.members.length)),pool=count*e.fee+e.added-e.deduction,p=placements(e),splits=e.splits||(e.entries.length===2?[70,30]:[50,30,20]),slots=[];
 for(let i=0;i<splits.length;i++)slots.push(i===splits.length-1?pool-sum(slots):Math.floor(pool*splits[i]/100));
 const groups=new Map();
 for(const x of p){const g=groups.get(x.rank)||[];g.push(x);groups.set(x.rank,g)}
 const awards=[];
 for(const [rank,g] of groups){const total=sum(slots.slice(rank-1,rank-1+g.length));g.forEach((x,i)=>{const cents=Math.floor(total/g.length)+(i<total%g.length?1:0);if(cents>0)awards.push({id:x.id,rank,cents})})}
 return {count,pool,p,splits,awards,unallocated:pool-sum(awards.map(a=>a.cents))};
}

 // Check if a real sequence of darts could bust on exactly the reported dart.
export function canBust(remaining,used,out){
 if(!Number.isInteger(remaining)||remaining<1||!Number.isInteger(used)||used<1||used>3)return false;
 let reachable=new Set([remaining]);
 for(let i=1;i<=used;i++){
  const next=new Set();
  for(const rem of reachable)for(const d of DART_LIST){
   const after=rem-value(d),bust=after<0||(out!=='open'&&after===1)||(after===0&&!isOut(d,out));
   if(bust&&i===used)return true;
   if(!bust&&after>0)next.add(after);
  }
  reachable=next;
 }
 return false;
}
// A match-level forfeit is one loss in double elimination, not withdrawal from the event.
export function recordWalkover(e,m,winner,reason){
 if(e.mode!=='Tournament'||!ready(e,m)||m.game||m.completedGames?.length||m.lineup)fail('Walkover requires an unstarted, ready tournament match.');
 const ids=entrants(e,m);if(!ids.includes(winner)||!['no_show','withdrawal','conceded','event_withdrawal'].includes(reason))fail('Select a winner and valid walkover reason.');
 m.result={winner,loser:ids.find(id=>id!==winner),walkover:reason};delete m.board;settle(e);
 return true;
}

// Withdrawal eliminates the whole entry (including a blind-draw team) from future rounds.
export function withdrawEntry(e,m,id){
 if(e.mode!=='Tournament'||!ready(e,m)||!entrants(e,m).includes(id))fail('Select an entry in a ready tournament match.');
 return recordWalkover(e,m,entrants(e,m).find(x=>x!==id),'event_withdrawal');
}

export function concedeActiveMatch(e,m,loser,reason){if(e.mode!=='Tournament'||!ready(e,m)||!m.game||m.game.winner!==null||!['match_concession','event_withdrawal'].includes(reason)||!entrants(e,m).includes(loser))fail('Select an unfinished active tournament match and a valid conceding entry. Confirm an already won set first.');m.result={winner:entrants(e,m).find(x=>x!==loser),loser,concession:reason};delete m.board;settle(e);return true;}
