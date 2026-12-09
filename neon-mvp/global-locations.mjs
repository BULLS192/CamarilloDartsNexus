import {validateUSLocation} from './us-address.mjs';
import {validateLocations,boardKey} from './locations.mjs';
import {blankWorkspace} from './access.mjs';
const norm=x=>String(x??'').trim().toLowerCase().replace(/\s+/g,' ');
export function normalizeMigratedLocation(l){
 return {...l,boards:l.boards.map(b=>b.model==='Arachnid Galaxy 3 (G3)'&&(!b.manufacturer||b.manufacturer==='Arachnid')?{...b,manufacturer:'Arachnid',model:'Galaxy 3 (G3)'}:b)};
}
export function mergeLegacyLocations(states,same){
 const byId=new Map();
 for(const s of states)for(const raw of s?.locations??[]){
  const l=normalizeMigratedLocation(raw);
  if(byId.has(l.id)&&!same(byId.get(l.id),l))throw Error('Conflicting saved location IDs require manual reconciliation.');
  byId.set(l.id,l);
 }
 const out=[...byId.values()];if(!validateLocations(out))throw Error('Invalid legacy location directory');return out;
}
export function withGlobalLocations(state,org,locations){return {...(state??blankWorkspace(org)),locations};}
export function sharedBoardKeys(bookings){return [...new Set(bookings.filter(b=>b.locationId).map(b=>boardKey(b,b.board)))].sort();}
function physicalKey(l){return l.address1?.trim()?[l.address1,l.address2,l.city,l.state,l.postal,l.country].map(norm).join('|'):null;}
export function validateGlobalChange(previous,next,bookings,same){
 if(!validateLocations(next))return false;
 const byId=new Map(next.map(l=>[l.id,l]));
 // No hard deletion or venue-ID reassignment. Deactivate an unused location instead.
 if(previous.some(l=>!byId.has(l.id)))return false;
 const old=new Map(previous.map(l=>[l.id,l]));
 for(const l of next){
  if(!old.has(l.id)||['country','state','postal','phone'].some(k=>old.get(l.id)[k]!==l[k])){if(!validateUSLocation(l))return false;}
  const key=physicalKey(l);if(key&&(!old.has(l.id)||physicalKey(old.get(l.id))!==key)&&next.some(x=>x.id!==l.id&&physicalKey(x)===key))return false;
 }
 for(const b of bookings){
  if(!b.locationId)continue;
  const before=old.get(b.locationId),after=byId.get(b.locationId);
  if(!before||!after?.active||!same(before.boards,after.boards))return false;
 }
 return true;
}
