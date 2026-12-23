export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h=esc;
export const usd=c=>c==null?'Not confirmed':(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const btn=(label,action,attrs='')=>'<button type="button" data-city-action="'+action+'" '+attrs+'>'+h(label)+'</button>';
// Draw actual graph sources, with centered winner progression and a distinct losers
// lane. No assumed match ordering, and the third-place / reset match is explicit.
export function bracketLayout(matches){
 const m=matches.filter(x=>x.phase==='bracket'||x.phase==='third');const wins=m.filter(x=>x.stage==='Winners'),losers=m.filter(x=>x.stage==='Losers'),doubles=losers.length>0;
 if(!doubles&&wins.length>=3&&!m.some(x=>x.phase==='third')){const last=Math.max(...wins.map(x=>x.round)),semis=wins.filter(x=>x.round===last-1);if(semis.length===2)m.push({id:'third-preview',phase:'third',stage:'Third place',players:['TBD','TBD'],ready:false,sources:semis.map(x=>({kind:'loser',id:x.id}))});}
 const cw=264,step=132,left=16,top=65,pos=new Map(),heads=[];
 const winnerRounds=Math.max(1,...wins.map(x=>x.round)),loserRounds=Math.max(0,...losers.map(x=>x.round));
 const first=wins.filter(x=>x.round===1),winHeight=Math.max(230,first.length*step+100);
 for(let r=1;r<=winnerRounds;r++){
  const round=wins.filter(x=>x.round===r),x=left+(r-1)*cw;
  heads.push({x,y:20,label:doubles?'Winners · Round '+r:r===winnerRounds?'Final':r===winnerRounds-1?'Semi-finals':r===winnerRounds-2?'Quarter-finals':'Round '+r});
  round.forEach((n,j)=>{const prior=(n.sources??[]).map(src=>pos.get(src?.id)).filter(Boolean),y=prior.length===2?(prior[0].y+prior[1].y)/2:top+j*step*2**(r-1);pos.set(n.id,{x,y});});
 }
 const lower=winHeight+64,lossHeight=Math.max(250,Math.max(1,...Array.from({length:loserRounds},(_,i)=>losers.filter(x=>x.round===i+1).length))*step+90);
 for(let r=1;r<=loserRounds;r++){
  const round=losers.filter(x=>x.round===r),x=left+(r-1)*cw;
  heads.push({x,y:lower-45,label:'Losers · Round '+r});
  round.forEach((n,j)=>pos.set(n.id,{x,y:lower+(j+.5)*((lossHeight-80)/round.length)-42}));
 }
 let right=Math.max(winnerRounds,loserRounds)*cw+left,extra=0;
 for(const n of m.filter(x=>x.stage==='Final'||x.stage==='Reset')){
  const x=right+extra*cw,y=Math.max(top,Math.round((winHeight+lower)/2)-36);
  heads.push({x,y:20,label:n.stage==='Reset'?'Grand final reset':'Grand final'});pos.set(n.id,{x,y});extra++;
 }
 const third=m.find(x=>x.phase==='third');
 if(third){const x=left+(winnerRounds-1)*cw,y=Math.max(winHeight-25,(pos.get(wins.at(-1)?.id)?.y??top)+step);heads.push({x,y:y-32,label:'Third-place playoff'});pos.set(third.id,{x,y});}
 const width=Math.max(left+cw,...[...pos.values()].map(p=>p.x+242)),height=Math.max(240,...[...pos.values()].map(p=>p.y+110),doubles?lower+lossHeight:0);
 return {matches:m,pos,heads,width,height,doubles};
}
export function graphicBracket(matches,names,manage=false){
 const l=bracketLayout(matches),{matches:m,pos,heads,width,height,doubles}=l;if(!m.length)return '';
 const edges=[];for(const match of m){const t=pos.get(match.id);for(const [i,src] of (match.sources??[]).entries()){
  const f=pos.get(src?.id);if(!f||!['winner','loser'].includes(src.kind))continue;const y1=f.y+44,y2=t.y+35+i*25,x1=f.x+218,x2=t.x;
  const bend=x2>x1?(x1+x2)/2:x1+17;let d=x2>x1?'M'+x1+' '+y1+' H'+bend+' V'+y2+' H'+x2:'M'+x1+' '+y1+' H'+bend+' V'+(y2-17)+' H'+(x2-9)+' V'+y2+' H'+x2;
  edges.push('<path d="'+d+'" fill="none" stroke="'+(src.kind==='loser'?'#c68b48':'#70a4c2')+'" stroke-width="1.6" '+(src.kind==='loser'?'stroke-dasharray="5 4"':'')+'/>');
 }}
 const cards=m.map(x=>{const p=pos.get(x.id),players=x.players??x.ids?.map(id=>names.get(id)??'TBD')??[],winner=x.result?.winner,score=x.result?.legs;
 const status=x.result?.skip?'Not needed':x.result?.bye?'Bye':x.result?'Complete':x.board?'Board '+x.board:(x.ready||players.every(n=>n!=='TBD'))?'Ready':'Waiting';
 return '<article class="city-bracket-node '+(x.board?'city-board-active':'')+(x.result?.skip?' city-bracket-skip':'')+'" style="left:'+p.x+'px;top:'+p.y+'px"><div class="city-bracket-meta"><span>'+h(x.phase==='third'?'3rd place':x.id)+'</span><span>'+h(status)+'</span></div>'+players.map((name,j)=>{const src=x.sources?.[j],label=name!=='TBD'?name:src?.kind==='winner'?'Winner of '+src.id:src?.kind==='loser'?'Loser of '+src.id:x.result?.bye?'Bye':'TBD';return '<div class="city-bracket-player '+(winner&&(winner===name||winner===x.ids?.[j])?'city-winner':'')+'"><span title="'+h(label)+'">'+h(label)+'</span><strong>'+h(score?.[j]??(x.live?.winners?x.live.winners.filter(v=>v===(x.ids?.[j]??name)).length:'—'))+'</strong></div>';}).join('')+(manage&&x.id!=='third-preview'?'<button data-city-action="focus-match" data-match="'+h(x.id)+'" data-phase="'+h(x.phase)+'">Match details</button>':'')+'</article>';
 }).join('');
 return '<section class="panel city-bracket"><div class="row"><h3>Knockout bracket</h3><span class="muted">'+(doubles?'Double elimination · reset only if needed':'Single elimination · third-place playoff')+'</span></div><p class="muted city-bracket-legend">Solid = winner advances · dashed = loser advances to losers bracket or placement match. Scroll to view all rounds.</p><div class="city-bracket-scroll"><div class="city-bracket-canvas" style="width:'+width+'px;height:'+height+'px"><svg aria-hidden="true" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+edges.join('')+'</svg>'+heads.map(x=>'<div class="city-bracket-heading" style="left:'+x.x+'px;top:'+x.y+'px">'+h(x.label)+'</div>').join('')+cards+'</div></div></section>';
}
export function scorePanel({players,score,cork,board,match},mult=1,mode='director'){
 const names=new Map(players.map(p=>[p.id,p.name]));const name=id=>names.get(id)??'—',ids=players.map(p=>p.id),s=score,game=s?.game??'501 SIDO';
 const header='<div class="row"><div class="spacer"><h2>Board '+h(board)+' · '+h(match)+'</h2><p>'+h(game)+'</p></div><span class="badge">Live scoring</span></div>';
 const scores='<div class="city-score-pair">'+players.map((p,i)=>'<div class="city-score-side '+(s?.turn===p.id?'city-turn':'')+'"><small>'+h(p.name)+'</small><div class="city-score-number">'+h(s?.remaining&&game!=='Cricket'?s.remaining[i]:game==='Cricket'?s?.points?.[i]??0:game==='301 DIDO'?301:501)+'</div><span>'+h(s?.winners?.filter(x=>x===p.id).length??0)+' legs'+(s?.turn===p.id?' · THROWING':'')+'</span>'+(s?.darts?' · '+s.darts[i]+' darts':'')+'</div>').join('')+'</div>';
 const cricket=game==='Cricket'&&s?.marks?'<div class="city-cricket"><table><thead><tr><th>'+h(players[0].name)+'</th><th>Target</th><th>'+h(players[1].name)+'</th></tr></thead><tbody>'+s.targets.map((n,i)=>'<tr><td>'+['—','/','X','⊗'][s.marks[0][i]]+'</td><th>'+h(n===25?'Bull':n)+'</th><td>'+['—','/','X','⊗'][s.marks[1][i]]+'</td></tr>').join('')+'</tbody></table></div>':'';
 const start=!s||s.turn==null?(!s||s.legIndex===0?'<label>Coin toss winner<select data-coin-toss><option value="">Select actual winner</option>'+players.map(p=>'<option value="'+h(p.id)+'">'+h(p.name)+'</option>').join('')+'</select></label><p>Coin toss winner has the first cork option. Record the actual first thrower after corking.</p>':'<p>Cork option: '+h(name(s.corkOption))+'. '+(s.legIndex===1?'Loser of leg 1.':'Loser of the original coin toss.')+' Select the actual first thrower.</p>')+'<div class="row">'+players.map(p=>btn(p.name+' starts','start-leg','data-starter="'+h(p.id)+'" class="primary"')).join('')+'</div>':'';
 const winner=s?.winner?'<div class="city-confirm"><strong>'+h(name(s.winner))+' wins the leg</strong>'+btn('Confirm leg result','confirm-leg','class="primary"')+btn('Undo last dart','undo-dart')+'</div>':'';
 const pending=s?.pending?.map(d=>d.m===0?'Miss':d.n===25?(d.m===2?'DB':'Bull'):(d.m===1?'S':d.m===2?'D':'T')+d.n).join(' · ')??'';
 const keyboard=s?.turn&&!s.winner?'<div class="city-controls"><div class="row">'+[1,2,3].map(n=>btn(['','Single','Double','Triple'][n],'mult','data-mult="'+n+'" '+(mult===n?'class="primary"':''))).join('')+'</div><div class="city-dartpad">'+Array.from({length:20},(_,i)=>btn(String(i+1),'dart','data-n="'+(i+1)+'" data-m="'+mult+'"')).join('')+btn('Bull 25','dart','data-n="25" data-m="1"')+btn('Double bull 50','dart','data-n="25" data-m="2"')+btn('Miss','dart','data-n="0" data-m="0"')+'</div><p>Current visit: '+h(pending||'No darts entered')+'</p>'+btn('Undo last dart','undo-dart')+'</div>':'';
 const recent=s?.recent?.length?'<h3>Recent visits</h3><ul>'+s.recent.map(v=>'<li>'+h(name(v.player))+': '+h((v.darts??[]).map(d=>d.m===0?'Miss':d.n===25?(d.m===2?'DB':'Bull'):(d.m===1?'S':d.m===2?'D':'T')+d.n).join(' · '))+' — '+h(v.bust?'Bust':v.won?'Checkout':v.scored)+'</li>').join('')+'</ul>':'';
 return '<section class="panel city-scoring">'+header+scores+cricket+start+winner+keyboard+recent+'</section>';
}
