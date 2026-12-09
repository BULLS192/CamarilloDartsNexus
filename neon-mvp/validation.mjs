import {isDeepStrictEqual as same} from 'node:util';
import {buildBracket,fixtures,settle,ready,entrants,entry,validateRules,newGame,addVisit,finalize,champion,payouts} from './engine.mjs';
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&x.length>0&&x.length<=150;
const normalize=x=>x.trim().toLowerCase();
function ensure(ok){if(!ok)throw Error('Invalid competition state')}
function verifyEvent(e,org,boards,usedBoards,usedPeople){
 ensure(record(e)&&e.org===org&&id(e.id)&&['Tournament','League'].includes(e.mode)&&typeof e.name==='string'&&e.name.trim()&&e.name.length<=120);
 ensure(Array.isArray(e.entries)&&e.entries.length>=2&&e.entries.length<=128&&Array.isArray(e.matches)&&e.matches.length<=10000);
 ensure(e.mode==='League'?e.format==='roundrobin':['single','double'].includes(e.format));
 validateRules(e.rules);
 const ids=new Set(),people=new Set();
 for(const x of e.entries){
  ensure(record(x)&&id(x.id)&&!ids.has(x.id)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=512&&Array.isArray(x.members)&&x.members.length>=(e.mode==='League'?5:1)&&x.members.length<=256);
  ids.add(x.id);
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
  if(m.game!==null){
   ensure(ready(expected,n)&&record(m.game)&&same(m.game.rules,e.rules)&&Array.isArray(m.game.history)&&m.game.history.length<=5000);
   const game=newGame(e.rules);
   for(const h of m.game.history){ensure(record(h)&&record(h.input));addVisit(game,h.input)}
   ensure(same(game,m.game));n.game=game;
   if(m.result!==null)finalize(expected,n);
  }
  ensure(same(m.result,n.result));
  if(m.board!==undefined){
   ensure(ready(expected,n)&&boards.includes(m.board)&&!usedBoards.has(m.board));usedBoards.add(m.board);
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
  const ids=new Set(),usedBoards=new Set(),usedPeople=new Set();
  for(const e of state.events){ensure(!ids.has(e?.id));verifyEvent(e,org,boards,usedBoards,usedPeople);ids.add(e.id)}
  return state.selected===null||ids.has(state.selected);
 }catch{return false}
}
// Lock entrant order, game format, and previously confirmed results. Corrections require a separate audited workflow.
export function validateTransition(previous,next){
 if(!previous)return true;
 const locked=['id','org','mode','name','venue','date','kind','series','division','equipment','draw','format','rules','entries','fee','added','deduction','created'];
 for(const old of previous.events){
  const e=next.events.find(x=>x.id===old.id);
  if(!e||locked.some(k=>!same(old[k],e[k])))return false;
  for(const m of old.matches){
   if(m.result&&!m.result.bye&&!m.result.skip){
    const updated=e.matches.find(x=>x.id===m.id);
    if(!updated||!same(updated.result,m.result)||!same(updated.game,m.game))return false;
   }
  }
 }
 return true;
}
