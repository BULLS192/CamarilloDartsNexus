import {newGame,addVisit,undoVisit,avg,TARGETS,entrants,ready,settle} from './engine.mjs';
const check=(v,msg)=>{if(!v)throw Error(msg)};
export const matchList=e=>[...e.groupMatches.map(m=>({phase:'groups',m,ids:[m.a.id,m.b.id],ready:!m.result})),...(e.bracket?.matches??[]).map(m=>({phase:'bracket',m,ids:entrants(e.bracket,m),ready:!!ready(e.bracket,m)})),...(e.third?[{phase:'third',m:e.third,ids:e.third.ids,ready:!e.third.result}]:[])];
export function findMatch(e,phase,id){const item=matchList(e).find(x=>x.phase===phase&&x.m.id===id);check(item,'Unknown match');return item;}
export const rulesFor=index=>({game:index===1?'cricket':'01',start:index===2?301:501,in:index===2?'double':'open',out:'double',cricket:'standard',best:1});
export const legName=index=>['501 SIDO','Cricket','301 DIDO'][index]??'Complete';
function preview(game,pending){if(!pending.length||game.winner!==null)return game;const g=structuredClone(game);try{addVisit(g,{darts:[...pending,...Array.from({length:3-pending.length},()=>({n:0,m:0}))]});return g}catch{return game}}
export function scoreboard(m,ids){
 const l=m.live;if(!l)return null;
 const game=l.game,visible=game?preview(game,l.pending):null,i=l.winners.length;
 return {legIndex:i,game:legName(i),winners:l.winners,turn:game?ids[game.leg.turn]:null,starter:game?ids[l.starter]:null,pending:l.pending??[],
  remaining:visible?.leg.remaining??null,opened:visible?.leg.opened??null,marks:visible?.leg.marks??null,points:visible?.leg.points??null,darts:game?.leg.darts??[0,0],averages:game?[avg(game,0),avg(game,1)]:null,
  winner:game?.winner!=null?ids[game.winner]:null,targets:TARGETS,lastVisit:game?.history.at(-1)?.result??null,recent:game?.history.slice(-4).map(h=>({player:ids[h.result.player],darts:h.input.darts,scored:h.result.scored,bust:h.result.bust,won:h.result.won}))??[],
  corkOption:i===0?(m.corkRecorded?m.cork:null):i===1?ids.find(id=>id!==l.winners[0]):ids.find(id=>id!==m.cork),
  finished:!!m.result};
}
export function cityBoardAction(e,c,actor,onResult){
 const {m,ids,ready:matchReady,phase}=findMatch(e,c.phase,c.matchId);
 check((phase==='groups'&&e.status==='groups'||phase!=='groups'&&e.status==='knockout')&&matchReady&&!m.result,'Match is not ready or is already complete');
 const active=matchList(e).filter(x=>x.m!==m&&!x.m.result&&x.m.board);
 if(c.action==='assign'){
  check(actor.director,'Director required');check(Number.isInteger(c.board)&&c.board>=1&&c.board<=(e.boardCount??4),'Select a configured board');
  check(!m.board||m.board===c.board||!m.live,'Release an unstarted assignment before moving it');
  check(!active.some(x=>x.m.board===c.board),'Board is occupied');check(!active.some(x=>x.ids.some(id=>ids.includes(id))),'A player is already called to another board');
  m.scoreRevision=(m.scoreRevision??0)+1;m.board=c.board;m.calledAt=c.now??null;m.tabletHash=c.tabletHash??null;return;
 }
 if(c.action==='release'){
  check(actor.director&&!m.live,'Cannot release a started match. Use audited live editing.');delete m.board;delete m.tabletHash;delete m.calledAt;return;
 }
 check(m.board,'Call match to a board first');
 check(actor.director||actor.tablet===phase+'|'+m.id,'Scoring permission denied');m.scoreRevision=(m.scoreRevision??0)+1;
 m.live??={winners:[],completed:[],game:null,pending:[],starter:null};
 const l=m.live;
 if(c.action==='start-leg'){
  check(!l.game&&l.winners.length<3&&ids.includes(c.starter),'Select the actual first thrower after corking');
  if(l.winners.length===0){check(ids.includes(c.coinTossWinner),'Record the actual coin toss winner before starting leg one');m.cork=c.coinTossWinner;m.corkRecorded=true;}
  l.game=newGame(rulesFor(l.winners.length));l.starter=ids.indexOf(c.starter);l.game.leg.turn=l.starter;l.pending=[];return;
 }
 check(l.game,'Start the next leg first');
 if(c.action==='dart'){
  check(l.game.winner===null&&l.pending.length<3,'Confirm the finished leg');
  const d=c.dart;check(d&&Number.isInteger(d.n)&&Number.isInteger(d.m)&&((d.n===0&&d.m===0)||(d.n===25&&[1,2].includes(d.m))||(d.n>=1&&d.n<=20&&[1,2,3].includes(d.m))),'Invalid dart segment');
  check(l.game.history.length<1500,'Leg visit limit reached; ask director to review');
  const darts=[...l.pending,d],g=structuredClone(l.game);
  try{addVisit(g,{darts});l.game=g;l.pending=[]}
  catch(err){if(darts.length<3&&err.message==='A non-finishing visit must record all three darts (use Miss).')l.pending=darts;else throw err}
  return;
 }
 if(c.action==='undo-dart'){
  if(l.pending.length){l.pending.pop();return}
  const last=l.game.history.at(-1);check(last&&last.input?.darts,'No dart to undo');
  const darts=last.input.darts.slice(0,-1);undoVisit(l.game);l.pending=darts;return;
 }
 if(c.action==='confirm-leg'){
  check(l.game.winner!==null&&!l.pending.length,'Leg is not complete');l.winners.push(ids[l.game.winner]);l.completed.push(l.game);
  l.game=null;l.pending=[];l.starter=null;
  const needed=phase==='groups'?l.winners.length===3:ids.some(id=>l.winners.filter(x=>x===id).length===2);
  if(needed){onResult(m,ids,[...l.winners],phase);delete m.tabletHash;delete m.board;delete m.calledAt}
  return;
 }
 throw Error('Unknown scoring command');
}
export function correctBracket(e,target,winners,makeResult,rng){
 const b=e.bracket,old=new Map(b.matches.map(m=>[m.id,{m:structuredClone(m),ids:entrants(b,m)}]));
 const oldThird=e.third?structuredClone(e.third):null,invalidated=[];
 for(const m of b.matches){m.result=null;delete m.legs;delete m.live;delete m.board;delete m.tabletHash;delete m.calledAt;delete m.cork;delete m.corkRecorded;}
 e.third=null;settle(b);
 for(const m of b.matches){
  const prior=old.get(m.id),ids=entrants(b,m);
  if(m.id===target){check(ready(b,m),'Correction target no longer ready');makeResult(m,ids,winners,false,rng);settle(b);continue;}
  const same=prior.ids.every((id,i)=>id===ids[i]);
  if(same&&ready(b,m)&&prior.m.result&&!prior.m.result.bye&&!prior.m.result.skip){Object.assign(m,prior.m);settle(b);}
  else if(same&&ready(b,m)&&!prior.m.result){Object.assign(m,prior.m);}
  else if(prior.m.live||prior.m.board||prior.m.result&&!prior.m.result.bye&&!prior.m.result.skip)invalidated.push(m.id);
 }
 if(b.format==='single'){
  const rounds=b.matches.filter(m=>m.stage==='Winners'),last=Math.max(...rounds.map(m=>m.round)),semis=rounds.filter(m=>m.round===last-1);
  if(semis.length===2&&semis.every(m=>m.result?.loser)){
   const ids=semis.map(m=>m.result.loser);
   e.third=oldThird&&oldThird.ids.every((id,i)=>id===ids[i])?oldThird:{id:'third',stage:'Third place',round:1,ids,result:null};
  }
  if(oldThird&&(oldThird.result||oldThird.live||oldThird.board)&&e.third!==oldThird)invalidated.push('third');
 }
 return invalidated;
}
