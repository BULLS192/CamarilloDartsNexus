// Seed each group-rank tier together (winners receive byes before runners-up).
// Within a tier, separate group-mates in the bracket tree as far as possible.
// Deterministic for a given ranked draw; never changes a player's earned rank.
export function seededKnockout(ranked,advance){
 const entries=Array.from({length:advance},(_,r)=>ranked.map((group,g)=>({id:group[r].id,group:g,rank:r}))).flat();
 let size=2;while(size<entries.length)size*=2;
 let layout=[1,2];for(let s=4;s<=size;s*=2)layout=layout.flatMap(x=>[x,s+1-x]);
 const pos=new Map(layout.map((seed,i)=>[seed-1,i]));
 const conflict=(a,b)=>{
  if(a===b)return 0;
  let x=pos.get(a),y=pos.get(b),round=0;
  while(x!==y){x=Math.floor(x/2);y=Math.floor(y/2);round++;}
  return 10**Math.max(0,Math.log2(size)-round);
 };
 // Only affected same-group pair costs are needed for a swap.
 const groupSlots=()=>{const map=new Map();entries.forEach((e,i)=>{if(!map.has(e.group))map.set(e.group,[]);map.get(e.group).push(i)});return map};
 for(let pass=0;pass<entries.length;pass++){
  const positions=groupSlots();let best=null,bestDelta=0;
  for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length&&entries[j].rank===entries[i].rank;j++){
   if(entries[i].group===entries[j].group)continue;
   const a=positions.get(entries[i].group).filter(k=>k!==i),b=positions.get(entries[j].group).filter(k=>k!==j);
   const delta=a.reduce((s,k)=>s+conflict(j,k)-conflict(i,k),0)+b.reduce((s,k)=>s+conflict(i,k)-conflict(j,k),0);
   if(delta<bestDelta){best=[i,j];bestDelta=delta;}
  }
  if(!best)break;const [i,j]=best;[entries[i],entries[j]]=[entries[j],entries[i]];
 }
 return entries.map(e=>e.id);
}
