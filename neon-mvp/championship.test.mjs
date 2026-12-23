import test from 'node:test';import assert from 'node:assert/strict';
import {newChampionship,applyChampionship,championshipView,purse,spots,qualified,championshipFund} from './championship.mjs';
const director={owner:true,director:true,ref:'nexus:owner'},member={owner:false,director:false,ref:'nexus:p0'};
const policy={fourPlace:'50-30-15-5',smallSlots:1,rounding:'championship'};
const rng=()=>.37;
function run(n,format,reset=false){
 let s=newChampionship(),eventId=s.events[0].id;
 const send=(action,c={},actor=director)=>s=applyChampionship(s,{action,eventId,...c},actor,rng);
 send('policy',policy);send('open');
 for(let i=0;i<n;i++){let ref='nexus:p'+i;send('register',{ref,name:'Player '+i});send('check',{ref,value:true});send('payment',{ref,value:true});}
 send('sponsor',{cents:10000});send('launch',{groupCount:2,advance:2});assert.equal(s.events[0].status,format);
 if(format==='groups'){
  for(const m of championshipView(s,director).events[0].matches)send('score',{phase:'groups',matchId:m.id,winners:[m.ids[0],m.ids[1],m.ids[0]]});
  for(const g of championshipView(s,director).events[0].groups)send('tiebreak',{group:g.id,order:g.rows.map(r=>r.id),reason:'Test recorded playoff order'});
  send('knockout');
 }
 let steps=0;
 while(true){const m=championshipView(s,director).events[0].matches.find(m=>m.phase!=='groups'&&m.ready);if(!m)break;const winner=m.ids[reset&&m.stage==='Final'?1:0];send('score',{phase:m.phase,matchId:m.id,winners:[winner,winner]});assert.ok(++steps<1000);}
 send('results');const awards=s.events[0].awards;
 assert.equal(new Set(awards.map(a=>a.id)).size,awards.length);
 assert.equal(awards.reduce((a,b)=>a+b.cents,0)+s.events[0].roundingHeld,n*800+10000);
 for(const a of awards)send('pay',{ref:a.id,value:true});send('close');
 assert.equal(qualified(s).size,spots(n,policy));assert.equal(championshipFund(s),n*200+s.events[0].roundingHeld);
 assert.throws(()=>send('payment',{ref:'nexus:p0',value:false}));
 let second=s.events[1].id;send('open',{eventId:second});
 assert.throws(()=>send('register',{eventId:second,ref:s.events[0].qualified[0],name:'Already qualified'}));
 return s;
}
test('all 4–7 player double elimination cases including reset',()=>{for(let n=4;n<=7;n++)for(const reset of [false,true])run(n,'knockout',reset)});
test('8–32 players complete round robin, cutoff ties, knockout and settlement',()=>{for(let n=8;n<=32;n++)run(n,'groups')});
test('workbook example and rounding',()=>{const p=purse(15,10000,policy);assert.deepEqual(p.amounts,[11000,7700,3300]);assert.equal(p.cut,3000);assert.equal(p.pool,22000);for(let n=4;n<=128;n++)for(const a of [0,10000,30000,10123])for(const fourPlace of ['50-30-15-5','50-25-15-10'])for(const rounding of ['first','championship']){const p=purse(n,a,{fourPlace,rounding});assert.equal(p.amounts.reduce((a,b)=>a+b,0)+p.remainder,p.pool);assert.ok(p.amounts.every(x=>x>=0));}});
test('registration authorization, no duplicate entry, no launch with unknown sponsor or unconfirmed rules',()=>{let s=newChampionship(),eventId=s.events[0].id;const send=(action,c={},actor=director)=>s=applyChampionship(s,{action,eventId,...c},actor,rng);assert.equal(s.events.length,17);assert.throws(()=>send('open',{},member));send('open');assert.throws(()=>send('register',{ref:'nexus:other',name:'Other'},member));send('register',{ref:member.ref,name:'Self'},member);assert.throws(()=>send('register',{ref:member.ref,name:'Self'},member));assert.throws(()=>send('payment',{ref:member.ref,value:true},member));assert.throws(()=>send('launch'));assert.throws(()=>send('policy',policy,member));assert.equal(championshipView(s,member).events[0].added,undefined);});
test('invalid all-three vs best of three results',()=>{let s=newChampionship(),eventId=s.events[0].id;const go=(action,c={})=>s=applyChampionship(s,{action,eventId,...c},director,rng);go('policy',policy);go('open');for(let i=0;i<8;i++){const ref='nexus:p'+i;go('register',{ref,name:'Player '+i});go('check',{ref,value:true});go('payment',{ref,value:true});}go('sponsor',{cents:0});go('launch',{groupCount:2,advance:2});let m=championshipView(s,director).events[0].matches[0];assert.throws(()=>go('score',{phase:'groups',matchId:m.id,winners:[m.ids[0],m.ids[0]]}));go('score',{phase:'groups',matchId:m.id,winners:[m.ids[0],m.ids[0],m.ids[1]]});assert.throws(()=>go('knockout'));});
test('finals eligibility and fund: four separate qualifiers, free final and trophy expense',()=>{
 let s=newChampionship();const go=(eventId,action,c={})=>s=applyChampionship(s,{eventId,action,...c},director,rng);
 go(s.events[0].id,'policy',policy);
 for(let i=0;i<4;i++){
  const eventId=s.events[i].id;go(eventId,'open');go(eventId,'sponsor',{cents:0});
  for(let j=0;j<4;j++){const ref='nexus:F'+i+'P'+j;go(eventId,'register',{ref,name:'Fictional '+i+'-'+j});go(eventId,'check',{ref,value:true});go(eventId,'payment',{ref,value:true});}
  go(eventId,'launch');
  while(true){const m=championshipView(s,director).events[i].matches.find(m=>m.ready);if(!m)break;go(eventId,'score',{phase:'bracket',matchId:m.id,winners:[m.ids[0],m.ids[0]]});}
  go(eventId,'results');for(const a of s.events[i].awards)go(eventId,'pay',{ref:a.id,value:true});go(eventId,'close');
 }
 const final=s.events.at(-1).id;assert.throws(()=>go(final,'open'));
 for(const e of s.events.slice(4,-1))go(e.id,'cancel');
 const fund=championshipFund(s);go(final,'open');assert.throws(()=>go(final,'register',{ref:'nexus:unqualified',name:'Unqualified'}));
 for(const [ref,name] of qualified(s)){go(final,'register',{ref,name});go(final,'check',{ref,value:true});assert.throws(()=>go(final,'payment',{ref,value:true}));}
 go(final,'sponsor',{cents:5000});go(final,'trophy',{cents:1000});go(final,'launch');
 while(true){const m=championshipView(s,director).events.at(-1).matches.find(m=>m.ready);if(!m)break;go(final,'score',{phase:'bracket',matchId:m.id,winners:[m.ids[0],m.ids[0]]});}
 go(final,'results');assert.equal(s.events.at(-1).awards[0].cents,fund+4000);const winner=s.events.at(-1).awards[0].id;go(final,'pay',{ref:winner,value:true});go(final,'close');assert.equal(s.events.at(-1).status,'complete');
});
