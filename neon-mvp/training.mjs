// Only server-generated fictional states enter this persistent training store.
import {newSimulation,simStep,simEvent,simSummary,takeOver,releaseManual,manualCommand} from './interactive-sandbox.mjs';
import {validateWorkspace} from './validation.mjs';
import {entrants,name} from './engine.mjs';
const fail=m=>{throw Error(m)};
const keys=['count','format','draw','game','best','boards','skill','consistency','seed'];
export function trainingCommand(previous,c){
 if(!c||!['create','advance','visit','undo','confirm'].includes(c.action))fail('Unsupported training action');
 let s;
 if(c.action==='create'){
  const cfg=Object.fromEntries(keys.filter(k=>Object.hasOwn(c.config??{},k)).map(k=>[k,c.config[k]]));
  s=newSimulation(cfg);
  // Persistent sessions are deliberately bounded to keep the shared free-plan database responsive.
  if(s.config.count>32||s.config.boards>8)fail('Persistent practice supports up to 32 players or 16 league teams and 8 boards. Use the local Sandbox for larger simulations.');
 }else{
  if(!previous)fail('Create a fictional session first.');
  s=structuredClone(previous);
  if(c.action==='advance'){
   if(!Number.isInteger(c.ticks)||c.ticks<1||c.ticks>20)fail('Advance 1–20 ticks at a time.');
   releaseManual(s);for(let i=0;i<c.ticks&&!s.done;i++)simStep(s);
  }else{
   takeOver(s,c.matchId);manualCommand(s,c.action,c.input,c.matchVersion);releaseManual(s);
  }
 }
 if(s.state.org!=='NEXUS Training Sandbox'||!validateWorkspace(s.state,s.state.org))fail('Training integrity check failed');
 if(JSON.stringify(s).length>2_000_000)fail('Training storage limit reached; start a smaller session.');
 return s;
}
export function trainingView(s){
 if(!s)return null;const e=simEvent(s);
 return {config:s.config,summary:simSummary(s),last:s.last,boards:e.matches.filter(m=>m.board&&m.game&&!m.result).map(m=>({id:m.id,board:m.board,players:entrants(e,m).map(id=>name(e,id)),version:m.commandVersion??0,game:m.game.rules.game,scores:m.game.rules.game==='01'?m.game.leg.remaining:m.game.leg.points,marks:m.game.rules.game==='cricket'?m.game.leg.marks:null,legs:m.game.legs,turn:m.game.leg.turn,winner:m.game.winner,visits:m.game.history.length})),matches:e.matches.filter(m=>m.result&&!m.result.bye&&!m.result.skip).map(m=>({id:m.id,stage:m.stage,round:m.round,winner:name(e,m.result.winner)}))};
}
export function trainingRevision(row,c,actor,hash){
 const revision=Number(row?.revision??0);
 if(row?.last_operation&&row.last_operation===c.operationId){if(row.last_actor!==actor||row.last_request_hash!==hash)throw Object.assign(Error('Training operation ID already used'),{status:409});return {revision,duplicate:true};}
 if(!Number.isSafeInteger(c.expectedRevision)||c.expectedRevision!==revision)throw Object.assign(Error('Training session changed on another device. Refresh before continuing.'),{status:409});
 return {revision:revision+1,duplicate:false};
}
