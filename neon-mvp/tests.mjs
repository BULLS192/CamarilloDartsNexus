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
