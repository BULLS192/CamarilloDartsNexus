import {validateLineup,validateHandicaps} from './league.mjs';
import {ready,entrants,entry,startMatch,addVisit,undoVisit,finalize,recordWalkover,withdrawEntry,concedeActiveMatch} from './engine.mjs';
import {boardPool,boardKey} from './locations.mjs';
const fail=m=>{throw Error(m)};
export function commandVersion(m){return m.commandVersion??0}
export function applyMatchCommand(state,c,otherBookings=[]){
 const e=state.events.find(e=>e.id===c.eventId),m=e?.matches.find(m=>m.id===c.matchId);
 if(!e||!m)fail('Match not found.');
 if(!Number.isSafeInteger(c.expectedVersion)||c.expectedVersion!==commandVersion(m))fail('Match changed on another device. Reload before scoring.');
 if(!ready(e,m))fail('Match not ready or already finalized.');
 const assigned=state.events.flatMap(e=>e.matches.filter(m=>m.board&&!m.result).map(m=>({e,m}))).filter(x=>x.e.id!==e.id||x.m.id!==m.id);
 function assign(){
  if(m.board)return;
  const people=new Set(entrants(e,m).flatMap(id=>entry(e,id)?.members||[]).map(x=>x.trim().toLowerCase()));
  if(assigned.some(x=>entrants(x.e,x.m).flatMap(id=>entry(x.e,id)?.members||[]).some(p=>people.has(p.trim().toLowerCase()))))fail('Participant already assigned to another board.');
  const used=new Set([...assigned.map(x=>boardKey(x.e,x.m.board)),...otherBookings.filter(b=>b.locationId).map(b=>boardKey(b,b.board))]);
  const available=boardPool(state,e).find(b=>!used.has(boardKey(e,b.id)));
  if(!available)fail('No compatible board available.');m.board=available.id;
 }
 let message='';
 switch(c.action){
  case 'assign':assign();message='Board assigned.';break;
  case 'release':delete m.board;message='Board released.';break;
  case 'start':{
   if(!m.game){if(!validateLineup(e,m,c.input?.lineup)||!validateHandicaps(e,c.input?.handicaps))fail('Select valid lineups and starting scores for every set.');}
   else if(c.input?.handicaps!==undefined||c.input?.lineup!==undefined)fail('Lineups and handicaps are locked after match start.');
   assign();if(!m.game&&e.leagueSheet){m.lineup=c.input.lineup;if(c.input.handicaps!==undefined)m.handicaps=c.input.handicaps;}startMatch(e,m);message='Match ready.';break;
  }
  case 'visit':{
   if(!m.game||!m.board)fail('Assign and start the match first.');
   const r=addVisit(m.game,c.input);message=r.bust?'Bust — original score restored':r.won?'Leg won!':'Visit recorded';break;
  }
  case 'undo':if(!m.game||!m.board||!m.game.history.length)fail('No visit to undo.');undoVisit(m.game);message='Visit undone.';break;
  case 'concede_active':concedeActiveMatch(e,m,c.input?.entryId,c.input?.reason);message='Concession recorded; existing visits retained.';break;
  case 'withdraw_entry':withdrawEntry(e,m,c.input?.entryId);message='Entry withdrawn from the tournament; confirmed scores preserved.';break;
  case 'walkover':if(c.input?.reason==='event_withdrawal')fail('Use the tournament withdrawal action.');recordWalkover(e,m,c.input?.winner,c.input?.reason);message='Walkover recorded. No scoring statistics created.';break;
  case 'confirm':if(!m.game||!m.board)fail('Assign and start the match first.');message=finalize(e,m)===false?'Set confirmed. Next set ready.':'Result confirmed.';break;
  default:fail('Unsupported match command.');
 }
 m.commandVersion=commandVersion(m)+1;
 return {message,finished:Boolean(m.result),matchVersion:m.commandVersion};
}
export function sameMatchState(a,b,same){
 return ['board','game','result','completedGames','lineup','handicaps','commandVersion'].every(k=>same(a[k],b[k]));
}
export function validateSnapshotMatchChanges(previous,next,same){
 if(!previous)return next.events.every(e=>e.matches.every(m=>!m.board&&!m.game&&!m.completedGames&&!m.lineup&&!m.handicaps&&!m.commandVersion&&(!m.result||m.result.bye||m.result.skip)));
 for(const e of next.events){
  const old=previous.events.find(x=>x.id===e.id);
  if(!old){if(e.matches.some(m=>m.board||m.game||m.completedGames||m.lineup||m.handicaps||m.commandVersion||(m.result&&!m.result.bye&&!m.result.skip)))return false;continue;}
  if(e.matches.length!==old.matches.length||e.matches.some((m,i)=>!sameMatchState(old.matches[i],m,same)))return false;
 }
 return true;
}
