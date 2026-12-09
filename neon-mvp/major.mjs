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

export function validStartTime(t){return t===undefined||t===''||typeof t==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t)}
// Unified registration and competition schedule; no duplicated launched draft.
export function majorSchedule(state,id){
 const q=majorSummary(state,id),seen=new Set(q.children.map(e=>e.draftId).filter(Boolean));
 const rows=[...q.children.map(e=>({id:e.id,name:e.name,date:e.date||'',startTime:e.startTime||'',draft:false,status:e.matches.length&&e.matches.every(m=>m.result)?'Completed':'In progress',people:e.entries.flatMap(x=>x.members)})),...q.drafts.filter(d=>!seen.has(d.id)).map(d=>({id:d.id,name:d.name,date:d.date||'',startTime:d.startTime||'',draft:true,status:'Registration open',people:d.registrations.filter(r=>r.checked).flatMap(r=>r.members)}))];
 rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.startTime||'99:99').localeCompare(b.startTime||'99:99')||a.name.localeCompare(b.name));
 const warnings=[];
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];if(!a.date||!a.startTime||a.date!==b.date||a.startTime!==b.startTime||a.status==='Completed'||b.status==='Completed')continue;
  const key=x=>x.trim().toLowerCase(),people=new Set(a.people.map(key)),shared=new Set(b.people.map(key).filter(p=>people.has(p)));
  if(shared.size)warnings.push({a:a.name,b:b.name,count:shared.size});
 }
 return {rows,warnings};
}
