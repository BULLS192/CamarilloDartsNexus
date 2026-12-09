const str=(v,n)=>typeof v==='string'&&v.length<=n;
const date=v=>v===''||(str(v,10)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
export function validMajorGroup(g,state){
 return !!g&&str(g.id,150)&&g.id.length>0&&str(g.name,150)&&g.name.trim().length>0&&date(g.startDate)&&date(g.endDate)&&(!g.startDate||!g.endDate||g.startDate<=g.endDate)&&str(g.notes,2000)&&(g.locationId===null||(str(g.locationId,150)&&(state.locations??[]).some(l=>l.id===g.locationId)));
}
export function validMajorChild(c,state){
 if(c.majorId===undefined||c.majorId===null||c.majorId==='')return true;
 const g=(state.majorEvents??[]).find(g=>g.id===c.majorId);
 return c.kind==='major'&&!!g&&(!g.locationId||g.locationId===c.locationId)&&(!g.startDate||!c.date||c.date>=g.startDate)&&(!g.endDate||!c.date||c.date<=g.endDate);
}
export function validateMajorEvents(state){
 const groups=state.majorEvents??[];
 if(!Array.isArray(groups)||groups.length>100)return false;
 const ids=new Set(),names=new Set();
 for(const g of groups){if(!validMajorGroup(g,state)||ids.has(g.id)||names.has(g.name.trim().toLowerCase()))return false;ids.add(g.id);names.add(g.name.trim().toLowerCase())}
 return [...state.events,...(state.drafts??[])].every(e=>validMajorChild(e,state));
}
export function validateMajorTransition(previous,next,same){
 if(!previous)return true;
 for(const g of previous.majorEvents??[]){
  if(previous.events.some(e=>e.majorId===g.id)){
   const after=(next.majorEvents??[]).find(x=>x.id===g.id);
   if(!after||['id','name','startDate','endDate','locationId'].some(k=>!same(g[k],after[k])))return false;
  }
 }
 return true;
}
export function majorSummary(state,id){
 const children=state.events.filter(e=>e.majorId===id),drafts=(state.drafts??[]).filter(d=>d.majorId===id&&!d.launchedEventId);
 const matches=children.flatMap(e=>e.matches.filter(m=>!m.result?.bye&&!m.result?.skip)),active=children.flatMap(e=>e.matches.filter(m=>m.board&&!m.result));
 return {children,drafts,matches:matches.length,completed:matches.filter(m=>m.result).length,activeBoards:active.length,entries:children.reduce((n,e)=>n+e.entries.length,0)};
}
