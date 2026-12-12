import {validatePlayoffs} from './playoffs.mjs';
import {validateMajorEvents,validateMajorTransition,validStartTime} from './major.mjs';
import {validateLeagueSheet,validateLineup,validateHandicaps,validateFixtureOverrides,validateFixtureTransition} from './league.mjs';
import {validateSeries,validateSeriesTransition} from './series.mjs';
import {validateDirector,validPlayerRef} from './director.mjs';
import {isDeepStrictEqual as same} from 'node:util';
import {buildBracket,fixtures,settle,ready,entrants,entry,validateRules,newGame,addVisit,finalize,champion,payouts,matchRules,recordWalkover,effectiveRules,concedeActiveMatch} from './engine.mjs';
import {validateLocations,boardPool,boardKey,validLocationForEvent,getLocation} from './locations.mjs';
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&x.length>0&&x.length<=150;
const normalize=x=>x.trim().toLowerCase();
function ensure(ok){if(!ok)throw Error('Invalid competition state')}
function verifyEvent(e,org,state,usedBoards,usedPeople){
 ensure(record(e)&&e.org===org&&id(e.id)&&['Tournament','League'].includes(e.mode)&&typeof e.name==='string'&&e.name.trim()&&e.name.length<=120);
 ensure(e.published===undefined||typeof e.published==='boolean');
 ensure(Array.isArray(e.entries)&&e.entries.length>=2&&e.entries.length<=128&&Array.isArray(e.matches)&&e.matches.length<=10000);
 ensure(e.mode==='League'?e.format==='roundrobin':['single','double'].includes(e.format));
 ensure(validStartTime(e.startTime)&&validateFixtureOverrides(e));validateRules(e.rules);const plan=matchRules(e);ensure(plan.every(r=>r.startBySide===undefined)&&same(plan[0],e.rules)&&validLocationForEvent(state,e)&&validateLeagueSheet(e.leagueSheet,plan,e.kind==='league_playoff'?'League':e.mode));
 const ids=new Set(),people=new Set();
 for(const x of e.entries){
  ensure(record(x)&&id(x.id)&&!ids.has(x.id)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=512&&Array.isArray(x.members)&&x.members.length>=(e.mode==='League'?5:1)&&x.members.length<=256);
  ids.add(x.id);
  if(x.memberRefs!==undefined)ensure(Array.isArray(x.memberRefs)&&x.memberRefs.length===x.members.length&&x.memberRefs.every(r=>r===null||validPlayerRef(r)));
  for(const p of x.members){ensure(typeof p==='string'&&p.trim()&&p.length<=200&&!people.has(normalize(p)));people.add(normalize(p));}
 }
 ensure([e.fee,e.added,e.deduction].every(x=>Number.isSafeInteger(x)&&x>=0)&&Number.isSafeInteger(people.size*e.fee+e.added)&&e.deduction<=people.size*e.fee+e.added);
 ensure(Array.isArray(e.paid)&&new Set(e.paid).size===e.paid.length&&e.paid.every(x=>ids.has(x)));
 if(e.splits!==undefined)ensure(Array.isArray(e.splits)&&e.splits.length>0&&e.splits.length<=ids.size&&e.splits.every(x=>Number.isFinite(x)&&x>0)&&Math.abs(e.splits.reduce((a,b)=>a+b,0)-100)<=0.00001);
 const expected={...e,matches:e.mode==='League'?fixtures([...ids]):buildBracket([...ids],e.format)};
 ensure(expected.matches.length===e.matches.length);
 settle(expected);
 for(let i=0;i<expected.matches.length;i++){
  const m=e.matches[i],n=expected.matches[i];
  ensure(record(m)&&m.id===n.id&&m.stage===n.stage&&m.round===n.round&&same(m.a,n.a)&&same(m.b,n.b));
  const past=m.completedGames??[];
  ensure(Array.isArray(past)&&past.length<plan.length);
  if(past.length||m.game!==null){
   ensure(ready(expected,n)&&record(m.game)&&validateLineup(e,n,m.lineup)&&validateHandicaps(e,m.handicaps));
   if(m.handicaps!==undefined)n.handicaps=m.handicaps;
   function replay(g,r){
    ensure(record(g)&&same(g.rules,r)&&Array.isArray(g.history)&&g.history.length<=5000);
    const game=newGame(r);
    for(const h of g.history){ensure(record(h)&&record(h.input));addVisit(game,h.input)}
    ensure(same(game,g));return game;
   }
   for(let j=0;j<past.length;j++){
    n.game=replay(past[j],effectiveRules(e,n,j));ensure(n.game.winner!==null);
    ensure(finalize(expected,n)===false);
   }
   n.game=replay(m.game,effectiveRules(e,n,past.length));
   if(m.result?.concession)concedeActiveMatch(expected,n,m.result.loser,m.result.concession);
   else if(m.result!==null)ensure(finalize(expected,n)===true);
  }
  if(m.result?.walkover) {ensure(!m.game&&!past.length&&m.board===undefined);recordWalkover(expected,n,m.result.winner,m.result.walkover);}
  if(!m.game)ensure(m.lineup===undefined&&m.handicaps===undefined);
  ensure(same(m.completedGames??[],n.completedGames??[]));
  ensure(same(m.result,n.result));
  if(m.board!==undefined){
   const key=boardKey(e,m.board);ensure(ready(expected,n)&&boardPool(state,e).some(b=>b.id===m.board)&&!usedBoards.has(key));usedBoards.add(key);
   for(const person of entrants(expected,n).flatMap(x=>entry(expected,x)?.members||[])){const p=normalize(person);ensure(!usedPeople.has(p));usedPeople.add(p)}
  }
 }
 ensure(e.paid.length===0||(Boolean(champion(expected))&&e.paid.every(id=>payouts(expected).awards.some(a=>a.id===id))));
}
export function validateWorkspace(state,org){
 try{
  ensure(record(state)&&state.version===1&&state.org===org&&['Tournament','League'].includes(state.mode)&&Array.isArray(state.events)&&state.events.length<=100);
  ensure(record(state.boards)&&Object.keys(state.boards).every(k=>k===org)&&record(state.series)&&Object.entries(state.series).every(([k,v])=>k.startsWith(org+'|')&&Number.isInteger(v)&&v>0));
  const boards=state.boards[org]??Array.from({length:8},(_,i)=>i+1);
  ensure(Array.isArray(boards)&&boards.length>=1&&boards.length<=64&&boards.every((b,i)=>b===i+1));
  ensure(validateLocations(state.locations??[])&&validateDirector(state)&&validatePlayoffs(state)&&validateSeries(state)&&validateMajorEvents(state));
  const ids=new Set(),usedBoards=new Set(),usedPeople=new Set();
  for(const e of state.events){ensure(!ids.has(e?.id));verifyEvent(e,org,state,usedBoards,usedPeople);ids.add(e.id)}
  return state.selected===null||ids.has(state.selected);
 }catch{return false}
}
// Lock entrant order, game format, and previously confirmed results. Corrections require a separate audited workflow.
export function validateTransition(previous,next){
 if(!validateSeriesTransition(previous,next,same)||!validateMajorTransition(previous,next,same))return false;
 if(!previous)return true;
 for(const d of previous.drafts??[]){if(d.launchedEventId&&!same(d,(next.drafts??[]).find(x=>x.id===d.id)))return false;}
 for(const old of previous.events){
  if(!old.locationId||!old.matches.some(m=>m.board&&!m.result))continue;
  const now=next.events.find(e=>e.id===old.id);
  if(now?.matches.some(m=>m.board&&!m.result)){
   const before=getLocation(previous,old),after=getLocation(next,now);
   if(!before||!after||!after.active||!same(before.boards,after.boards))return false;
  }
 }
 const locked=['id','org','mode','name','venue','date','startTime','kind','series','division','equipment','draw','format','rules','matchPlan','leagueSheet','majorId','locationId','sourceLeagueId','playoffCount','draftId','entries','fee','added','deduction','created'];
 for(const old of previous.events){
  const e=next.events.find(x=>x.id===old.id);
  if(!e||locked.some(k=>!same(old[k],e[k]))||!validateFixtureTransition(old,e,same))return false;
  for(const m of old.matches){
   const priorSets=m.completedGames??[];
   const later=e.matches.find(x=>x.id===m.id);
   if(priorSets.length&&(!later||!same((later.completedGames??[]).slice(0,priorSets.length),priorSets)))return false;
   if(m.result&&!m.result.bye&&!m.result.skip){
    const updated=e.matches.find(x=>x.id===m.id);
    if(!updated||!same(updated.result,m.result)||!same(updated.game,m.game)||!same(updated.lineup,m.lineup)||!same(updated.handicaps,m.handicaps)||!same(updated.completedGames??[],m.completedGames??[]))return false;
   }
  }
 }
 return true;
}
