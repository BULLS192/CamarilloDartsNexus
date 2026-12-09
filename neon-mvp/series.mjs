import {champion,placements,name,entry} from './engine.mjs';
const normalize=s=>s.trim().toLowerCase();
export const seriesIdentity=x=>x.memberRefs?.[0]||'name:'+normalize(x.name);
const key=(org,series)=>org+'|'+series;
export const defaultBands=()=>[{through:1,points:100},{through:2,points:75},{through:4,points:55},{through:8,points:35},{through:16,points:20},{through:32,points:10},{through:128,points:5}];
export function defaultPolicy(state,series){return {threshold:state.series[key(state.org,series)]??200,minQualifiers:1,bands:defaultBands(),dates:[]}}
export function policyFor(state,series){return state.seriesPolicies?.[key(state.org,series)]??defaultPolicy(state,series)}
export function validatePolicy(p){
 if(!p||!Number.isSafeInteger(p.threshold)||p.threshold<1||p.threshold>1000000||!Number.isInteger(p.minQualifiers)||p.minQualifiers<1||p.minQualifiers>100||!Array.isArray(p.bands)||p.bands.length<1||p.bands.length>128||!Array.isArray(p.dates)||p.dates.length>100)return false;
 let rank=0,points=1000000;
 for(const b of p.bands){if(!b||!Number.isInteger(b.through)||b.through<=rank||b.through>128||!Number.isInteger(b.points)||b.points<0||b.points>points)return false;rank=b.through;points=b.points}
 if(rank!==128||new Set(p.dates).size!==p.dates.length)return false;
 return p.dates.every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d);
}
export function seriesNames(state){const prefix=state.org+'|';return [...new Set([...Object.keys(state.seriesPolicies??{}).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),...state.events.filter(e=>e.series&&['qualifier','series_final'].includes(e.kind)).map(e=>e.series)])].sort()}
export function seriesRows(state,series){
 const p=policyFor(state,series),rows=new Map();
 for(const e of state.events.filter(e=>e.org===state.org&&e.series===series&&e.kind==='qualifier'&&champion(e))){
  for(const place of placements(e)){
   const n=name(e,place.id),x=entry(e,place.id),id=seriesIdentity(x),r=rows.get(id)??{name:n,identityKey:id,playerRef:x.memberRefs?.[0]??null,played:0,points:0,wins:0};
   r.played++;r.points+=p.bands.find(b=>place.rank<=b.through)?.points??0;r.wins+=place.rank===1?1:0;rows.set(id,r);
  }
 }
 return [...rows.values()].map(r=>({...r,eligible:r.points>=p.threshold&&r.played>=p.minQualifiers})).sort((a,b)=>b.points-a.points||b.wins-a.wins||a.name.localeCompare(b.name));
}
export function validateSeries(state){
 const policies=state.seriesPolicies??{};
 if(!policies||typeof policies!=='object'||Array.isArray(policies)||Object.keys(policies).length>100)return false;
 const prefix=state.org+'|';
 if(!Object.entries(policies).every(([k,p])=>k.startsWith(prefix)&&k.length<=prefix.length+120&&k.slice(prefix.length).trim()&&validatePolicy(p)))return false;
 for(const s of seriesNames(state)){
  const events=state.events.filter(e=>e.series===s&&['qualifier','series_final'].includes(e.kind));
  if(events.some(e=>e.draw!=='singles'||e.mode!=='Tournament'||e.entries.some(x=>x.members.length!==1)))return false;
  if(events.filter(e=>e.kind==='series_final').length>1)return false;
 }
 return true;
}
export function validateSeriesTransition(previous,next,same){
 if(!previous)return next.events.every(e=>e.kind!=='series_final');
 for(const s of seriesNames(previous)){
  const prior=previous.events.filter(e=>e.series===s&&['qualifier','series_final'].includes(e.kind));
  // Published series rules and historical standings cannot be retroactively changed.
  if(prior.length&&!same(policyFor(previous,s),policyFor(next,s)))return false;
 }
 for(const e of next.events.filter(e=>!previous.events.some(x=>x.id===e.id))){
  if(!['qualifier','series_final'].includes(e.kind))continue;
  if(!e.series||!next.seriesPolicies?.[key(next.org,e.series)])return false;
  if(previous.events.some(x=>x.series===e.series&&x.kind==='series_final'))return false;
  if(e.kind==='series_final'){
   if(!finalReadiness(previous,e.series).ready)return false;
   const eligible=new Set(seriesRows(previous,e.series).filter(r=>r.eligible).map(r=>r.identityKey));
   if(e.entries.some(x=>!eligible.has(seriesIdentity(x))))return false;
  }
 }
 return true;
}

export function finalReadiness(state,series){
 const qualifiers=state.events.filter(e=>e.org===state.org&&e.series===series&&e.kind==='qualifier');
 const pending=qualifiers.filter(e=>!champion(e));
 const dates=policyFor(state,series).dates.filter(date=>!qualifiers.some(e=>e.date===date&&champion(e)));
 return {ready:pending.length===0&&dates.length===0&&seriesRows(state,series).filter(r=>r.eligible).length>=2,pending:pending.length,missingDates:dates};
}
