import {newChampionship,applyChampionship,championshipView,requestRegistration,qualified} from './championship.mjs';
export const demoActor={director:true,owner:true,ref:'nexus:demo-owner'};
export const demoSteps=['Open registration & guest request','Verify players, check-in and collect cash','Generate round robin & call board 1','Enter first live darts','Complete all three games & fixtures','Generate graphical knockout','Play semi-finals, final and third place','Enable live editing; correct semi-final','Replay affected matches & finalize','Settle prizes & qualify winner','Demonstrate December final'];
export function demoAt(step){
 let s=newChampionship(),eventId=s.events[0].id;const rng=()=>.37;
 const go=(action,c={})=>s=applyChampionship(s,{eventId,action,...c},demoActor,rng),view=()=>championshipView(s,demoActor).events.find(x=>x.id===eventId),match=()=>view().matches.find(m=>m.ready),score=m=>go('score',{phase:m.phase,matchId:m.id,winners:m.phase==='groups'?[m.ids[0],m.ids[1],m.ids[0]]:[m.ids[0],m.ids[0]]});
 const result=()=>({state:s,eventId,revision:step,championship:championshipView(s,demoActor)});
 if(step<0)return result();
 go('open');s=requestRegistration(s,{eventId,name:'Alex Demo',requestId:'00000000-0000-4000-8000-000000000001'});if(step===0)return result();
 const names=['Alex','Bailey','Casey','Dakota','Ellis','Finley','Gray','Harper'].map(x=>x+' Demo');
 for(let i=0;i<8;i++){const ref='nexus:DEMO-'+i,name=names[i];go(i?'register':'review-request',i?{ref,name}:{ref,name,accept:true,requestId:'00000000-0000-4000-8000-000000000001'});go('check',{ref,value:true});go('payment',{ref,value:true});}
 go('sponsor',{cents:10000});if(step===1)return result();
 go('launch',{groupCount:2,advance:2});const m=match(),scope={phase:m.phase,matchId:m.id},a=m.ids[0];go('assign',{...scope,board:1,tabletHash:'0'.repeat(64)});if(step===2)return result();
 const dart=(n,m)=>go('dart',{...scope,dart:{n,m}}),visit=(...arr)=>arr.forEach(([n,m])=>dart(n,m)),miss=()=>visit([0,0],[0,0],[0,0]),start=()=>go('start-leg',{...scope,starter:a,coinTossWinner:a}),confirm=()=>go('confirm-leg',scope);
 start();dart(20,3);if(step===3)return result();
 visit([20,3],[20,3]);miss();visit([20,3],[20,3],[20,3]);miss();visit([20,3],[19,3],[12,2]);confirm();
 start();visit([20,3],[19,3],[18,3]);miss();visit([17,3],[16,3],[15,3]);miss();visit([25,2],[25,1]);confirm();
 start();visit([20,2],[20,3],[20,3]);miss();visit([20,3],[19,3],[12,2]);confirm();
 for(const f of view().matches.filter(x=>x.ready))score(f);
 for(const g of view().groups)go('tiebreak',{group:g.id,order:g.rows.map(r=>r.id),reason:'Demonstration playoff order'});
 if(step===4)return result();go('knockout');if(step===5)return result();
 while(match())score(match());if(step===6)return result();
 const semi=view().matches.find(x=>x.phase==='bracket'&&x.round===1&&x.result?.loser);go('live-edit',{enabled:true});go('correct-match',{phase:'bracket',matchId:semi.id,winners:[semi.result.loser,semi.result.loser],reason:'Demo: director verified transposed result',cascade:true});if(step===7)return result();
 while(match())score(match());go('results');if(step===8)return result();
 for(const award of view().awards)if(award.cents)go('pay',{ref:award.id,value:true});go('close');if(step===9)return result();
 for(let q=1;q<=3;q++){eventId=s.events[q].id;go('open');go('sponsor',{cents:0});for(let i=0;i<4;i++){const ref='nexus:DEMO-Q'+q+'-'+i;go('register',{ref,name:'Demo Q'+q+' Player '+(i+1)});go('check',{ref,value:true});go('payment',{ref,value:true})}go('launch');while(match())score(match());go('results');for(const a of view().awards)if(a.cents)go('pay',{ref:a.id,value:true});go('close')}
 for(const e of s.events.slice(4,-1))go('cancel',{eventId:e.id});eventId=s.events.at(-1).id;go('open');for(const [ref,name] of qualified(s)){go('register',{ref,name});go('check',{ref,value:true})}go('sponsor',{cents:5000});go('trophy',{cents:1000});go('launch');while(match())score(match());go('results');for(const a of view().awards)if(a.cents)go('pay',{ref:a.id,value:true});go('close');return result();
}

// Fully isolated, reproducible draw for every entrant count in the revised workbook.
export function bracketDemo(n,complete=false){
 if(!Number.isInteger(n)||n<4||n>32)throw Error('Choose 4–32 demo entrants');
 let s=newChampionship(),eventId=s.events[0].id;
 const go=(action,c={})=>s=applyChampionship(s,{eventId,action,...c},demoActor,()=>.37),view=()=>championshipView(s,demoActor).events[0];
 go('open');go('sponsor',{cents:10000});
 for(let i=0;i<n;i++){const ref='nexus:LAB-'+(i+1);go('register',{ref,name:'Demo Player '+String(i+1).padStart(2,'0')});go('check',{ref,value:true});go('payment',{ref,value:true});}
 go('launch',n>=8?{groupCount:Math.ceil(n/4),advance:2}:{});
 if(n>=8){for(const m of view().matches)go('score',{phase:m.phase,matchId:m.id,winners:[m.ids[0],m.ids[1],m.ids[0]]});for(const g of view().groups)go('tiebreak',{group:g.id,order:g.rows.map(r=>r.id),reason:'Demo recorded playoff order'});go('knockout');}
 if(complete){let m;while((m=view().matches.find(x=>x.ready)))go('score',{phase:m.phase,matchId:m.id,winners:[m.ids[0],m.ids[0]]});go('results');}
 return {state:s,eventId};
}
