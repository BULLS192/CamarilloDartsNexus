// Pure read-only topology layout. Match sources remain the sole authority.
export function bracketLayout(matches){
 const groups=new Map();
 for(const m of matches){const stage=m.stage==='Final'||m.stage==='Reset'?'Championship':m.stage;const round=stage==='Championship'?(m.stage==='Final'?1:2):m.round;
 if(!groups.has(stage))groups.set(stage,new Map());const rounds=groups.get(stage);if(!rounds.has(round))rounds.set(round,[]);rounds.get(round).push(m);}
 return [...groups].map(([stage,rounds])=>{
 const ordered=[...rounds].sort((a,b)=>a[0]-b[0]),max=Math.max(...ordered.map(([,ms])=>ms.length)),height=64+max*100,width=ordered.length*250;
 const nodes=[],headings=[];
 for(const [i,[round,ms]] of ordered.entries()){
  headings.push({x:i*250+8,label:stage==='Championship'?(round===1?'Grand final':'If needed: reset'):'Round '+round});
  ms.forEach((m,j)=>nodes.push({id:m.id,x:i*250+8,y:44+(j+.5)*max*100/ms.length-40,w:210,h:80}));
 }
 const map=new Map(nodes.map(n=>[n.id,n])),edges=[],external=[];
 for(const [,ms] of ordered)for(const m of ms)for(const [slot,s] of [m.a,m.b].entries()){
  if(!s||s.kind==='entry')continue;
  const a=map.get(s.id),b=map.get(m.id);
  if(a&&b)edges.push({from:a.id,to:b.id,kind:s.kind,x1:a.x+a.w,y1:a.y+40,x2:b.x,y2:b.y+24+slot*32});
  else external.push({from:s.id,to:m.id,kind:s.kind,slot});
 }
 return {stage,width,height,nodes,edges,headings,external};
 });
}
export function bracketStatus(e,m,ready){
 return m.result?.skip?'skip':m.result?.bye?'bye':m.result?'complete':m.game?'in-progress':m.board?'assigned':ready(e,m)?'ready':'waiting';
}
