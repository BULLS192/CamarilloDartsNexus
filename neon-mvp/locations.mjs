// Organization-scoped venue inventory. Legacy unconfigured events retain their board pool.
const str=(x,n)=>typeof x==='string'&&x.length<=n;
// Community counts are evidence only, never bookable board inventory.
export function validateCommunityBoardReport(r){
 if(!r||r.source!=='MaxTheCap'||!str(r.checkedOn,20)||!Number.isInteger(r.total)||r.total<1||r.total>128||!Number.isInteger(r.soft)||r.soft<0)return false;
 const steel=r.steel===undefined?0:r.steel;
 if(!Number.isInteger(steel)||steel<0||steel+r.soft!==r.total||!r.platformCounts||typeof r.platformCounts!=='object'||Array.isArray(r.platformCounts))return false;
 const counts=Object.entries(r.platformCounts);
 return counts.every(([p,n])=>['BullShooter','DARTSLIVE','PHOENIX','Radikal Darts','Medalist'].includes(p)&&Number.isInteger(n)&&n>0)&&counts.reduce((a,[,n])=>a+n,0)===r.soft;
}
export function validateLocations(locations){
 if(!Array.isArray(locations)||locations.length>200)return false;
 const ids=new Set();
 for(const l of locations){
  if(!l||!str(l.id,150)||!l.id||ids.has(l.id)||!str(l.name,150)||!l.name.trim()||typeof l.active!=='boolean'||!Array.isArray(l.boards)||l.boards.length>128)return false;
  ids.add(l.id);
  if(l.communityInventory!==undefined){const r=l.communityInventory;if(!r||!['steel','soft'].every(k=>r[k]===null||Number.isInteger(r[k])&&r[k]>=0&&r[k]<=128)||(r.steel??0)+(r.soft??0)>128)return false;}
  if(l.latitude!==undefined||l.longitude!==undefined){if(typeof l.latitude!=='number'||typeof l.longitude!=='number'||!Number.isFinite(l.latitude)||!Number.isFinite(l.longitude)||Math.abs(l.latitude)>90||Math.abs(l.longitude)>180)return false;}
  if(l.verification!==undefined&&(!l.verification||Object.keys(l.verification).some(k=>!['address','equipment'].includes(k)||typeof l.verification[k]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(l.verification[k]))))return false;
  if(l.reportedModels!==undefined&&(!Array.isArray(l.reportedModels)||l.reportedModels.length>20||l.reportedModels.some(m=>!str(m,150))))return false;
  if(l.communityBoardReport!==undefined&&!validateCommunityBoardReport(l.communityBoardReport))return false;
  if(l.inventoryKnown!==undefined&&typeof l.inventoryKnown!=='boolean')return false;
  if(l.reportedPlatforms!==undefined&&(!Array.isArray(l.reportedPlatforms)||l.reportedPlatforms.length>10||l.reportedPlatforms.some(p=>!str(p,100)||!p.trim())))return false;
  for(const k of ['address1','address2','city','state','postal','country','contactName','phone','email','website','notes'])if(!str(l[k],k==='notes'?2000:300))return false;
  if(l.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email))return false;
  if(l.website&&!/^https?:\/\/[^\s]+$/i.test(l.website))return false;
  const bIds=new Set(),labels=new Set();
  for(const b of l.boards){
   if(!b||!Number.isInteger(b.id)||b.id<1||b.id>128||bIds.has(b.id)||!['Steel tip','Soft tip'].includes(b.dartType)||!str(b.label,100)||!b.label.trim()||labels.has(b.label.trim().toLowerCase())||!str(b.type,100)||!b.type.trim()||(b.manufacturer!==undefined&&!str(b.manufacturer,100))||!str(b.model,150)||!str(b.platform,100)||typeof b.enabled!=='boolean')return false;
   bIds.add(b.id);labels.add(b.label.trim().toLowerCase());
  }
 }
 return true;
}
export function getLocation(state,e){return (state.locations||[]).find(l=>l.id===e.locationId)}
export function boardPool(state,e){
 if(!e.locationId)return (state.boards[state.org]??Array.from({length:8},(_,i)=>i+1)).map(id=>({id,label:'Board '+id}));
 const l=getLocation(state,e);
 return l?.active?l.boards.filter(b=>b.enabled&&b.dartType===e.equipment):[];
}
export function boardKey(e,id){return JSON.stringify([e.locationId||null,id])}
export function boardLabel(state,e,id){return boardPool(state,e).find(b=>b.id===id)?.label||'Board '+id}
export function validLocationForEvent(state,e){
 if(e.locationId===undefined||e.locationId===null||e.locationId==='')return true;
 return typeof e.locationId==='string'&&!!getLocation(state,e)&&['Steel tip','Soft tip'].includes(e.equipment);
}
