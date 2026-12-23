import test from 'node:test';
import assert from 'node:assert/strict';
import {newChampionship,applyChampionship,championshipView,publicChampionshipView,championshipFund,qualifierLedger} from './championship.mjs';
import {bracketDemo,demoActor} from './championship-demo.mjs';
import {bracketLayout,graphicBracket} from './championship-display.mjs';
import {qualifierReport} from './championship-report.mjs';
import {seededKnockout} from './championship-seeding.mjs';
import {buildBracket} from './engine.mjs';
const rng=()=>.37;
function setup(n,coupon=false,reset=false){
 let s=newChampionship(),eventId=s.events[0].id;
 const go=(action,c={},actor=demoActor)=>s=applyChampionship(s,{eventId,action,...c},actor,rng);
 const view=()=>championshipView(s,demoActor).events[0],state=()=>s;
 go('open');go('sponsor',{cents:0});
 for(let i=0;i<n;i++){let ref='nexus:P'+i;go('register',{ref,name:'Player '+i});go('check',{ref,value:true});go('payment',{ref,value:true,...(coupon&&i===0?{method:'coupon',note:'Voucher = A'}:{})});}
 return {go,view,state};
}
function finish({go,view},reset=false){let m,played=0;while((m=view().matches.find(m=>m.ready))){const w=m.ids[reset&&m.stage==='Final'?1:0];go('score',{phase:m.phase,matchId:m.id,winners:[w,w]});played++;assert.ok(played<1000)}go('results');return played}
test('coupon shortfall, director funding, reimbursement and treasury reversal',()=>{
 const x=setup(4,true),{go,view,state}=x;assert.equal(view().ledger.cash,3000);assert.equal(view().ledger.credit,1000);assert.throws(()=>go('payment',{ref:'nexus:P0',value:true}));
 assert.ok(!JSON.stringify(publicChampionshipView(state())).includes('Voucher'));
 go('launch');finish(x);
 const l=view().ledger;assert.deepEqual([l.gross,l.cash,l.prizes,l.nominalCut,l.rounding,l.net,l.reimbursement],[4000,3000,3100,800,100,-100,100]);
 assert.throws(()=>go('pay',{ref:view().awards[0].id,value:true}),/shortfall/);go('director-advance',{value:true});for(const a of view().awards)go('pay',{ref:a.id,value:true});
 assert.throws(()=>go('director-advance',{value:false}));go('treasury-settled',{value:true});assert.throws(()=>go('pay',{ref:view().awards[0].id,value:false}));go('close');assert.equal(championshipFund(state()),-100);
 assert.ok(qualifierReport(view()).includes('"Net SCD contribution (negative = reimbursement)","-1"'));
});
test('host roster is additive; explicit overrides and private ledger preserved',()=>{
 let s=newChampionship();assert.equal(s.events.filter(e=>e.host).length,8);const target=s.events[1];const original=target.host;delete target.host;
 assert.equal(championshipView(s,demoActor).events[1].host,original);
 s=applyChampionship(s,{eventId:target.id,action:'host',name:''},demoActor);assert.equal(championshipView(s,demoActor).events[1].host,null);assert.equal(publicChampionshipView(s).events[1].host,undefined);
 assert.throws(()=>applyChampionship(s,{eventId:target.id,action:'host',name:'Another'},{ref:'nexus:viewer'}));
});
test('every 4–7 field has exactly two losses per eliminated player; reset follows losers-side win',()=>{
 for(let n=4;n<=7;n++)for(const reset of [false,true]){const x=setup(n);x.go('launch');assert.equal(finish(x,reset),2*n-2+Number(reset));const v=x.view(),played=v.matches.filter(m=>m.result?.loser);
 for(const p of v.entries)assert.equal(played.filter(m=>m.result.loser===p.id).length,p.id===v.champion?Number(reset):2);
 assert.equal(v.matches.find(m=>m.stage==='Reset').result.skip===true,!reset);}
});
test('rank tier seeding, bye priority and avoidable same-group rematches across workbook sizes',()=>{
 for(let n=8;n<=32;n++)for(let g=2;g<=Math.floor(n/2);g++)for(let a=1;a<=Math.floor(n/g);a++){
 if(g*a<4)continue;
 const ranked=Array.from({length:g},(_,i)=>Array.from({length:a},(_,r)=>({id:i+'-'+r}))),ids=seededKnockout(ranked,a);
 assert.equal(ids.length,g*a);assert.equal(new Set(ids).size,ids.length);
 ids.forEach((id,i)=>assert.equal(Number(id.split('-')[1]),Math.floor(i/g)));
 const first=buildBracket(ids,'single').filter(m=>m.round===1);
 for(const m of first)if(m.a&&m.b)assert.notEqual(m.a.id.split('-')[0],m.b.id.split('-')[0],n+' entrants '+g+' groups '+a+' advance');
 }
});
test('interactive bracket demo completes all workbook fields, graph nodes clear and public data isolated',()=>{
 for(let n=4;n<=32;n++)for(const complete of [false,true]){const e=publicChampionshipView(bracketDemo(n,complete).state).events[0],l=bracketLayout(e.matches);
 assert.equal(e.checked,n);assert.ok(l.pos.size>0);assert.equal(l.doubles,n<8);assert.equal(l.matches.some(m=>m.phase==='third'),n>=8);
 const p=[...l.pos.values()];for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)assert.ok(Math.abs(p[i].x-p[j].x)>=218||Math.abs(p[i].y-p[j].y)>=110);
 assert.ok(graphicBracket(e.matches,new Map()).includes('Knockout bracket'));
 assert.equal(Boolean(e.awards.length),complete);assert.ok(!JSON.stringify(e).includes('nexus:LAB'));
 }
});
