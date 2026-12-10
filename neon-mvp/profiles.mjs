import {entrants,entry} from './engine.mjs';
import {playerStatistics} from './league.mjs';
// Derive only from confirmed, actually scored matches. Never merge distinct identities on names.
export function competitionProfiles(state){
 const rows=new Map();
 for(const e of state.events)for(const m of e.matches){
  if(!m.result||m.result.bye||m.result.skip||m.result.walkover||m.result.concession||!m.game)continue;
  const ids=entrants(e,m);
  for(const p of playerStatistics(e,m)){
   const x=entry(e,ids[p.side]),i=x.members.indexOf(p.player),ref=x.memberRefs?.[i]??null;
   // Names without verified IDs are event-local, and never silently merged across events.
   const key=ref||'guest:'+e.id+':'+x.id+':'+i;
   const r=rows.get(key)||{key,ref,name:p.player,matches:0,darts01:0,points01:0,dartsCricket:0,marksCricket:0,events:new Set()};
   r.matches++;r.events.add(e.id);
   for(const k of ['darts01','points01','dartsCricket','marksCricket'])r[k]+=p[k];
   rows.set(key,r);
  }
 }
 return [...rows.values()].map(r=>({...r,events:r.events.size,ppd:r.darts01?r.points01/r.darts01:null,mpr:r.dartsCricket?r.marksCricket*3/r.dartsCricket:null})).sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
}
// Explicitly provisional evidence quality, not a new official handicap or a source-weighted rating.
export function sourceEvidence(p){
 const numeric=(x,limit)=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=limit?Number(x):null;
 return [['BullShooter','bullshooter'],['EDC','edc'],['TOC','toc']].map(([label,k])=>({label,ppd:numeric(p[k+'_ppd'],60),mpr:numeric(p[k+'_mpr'],9),date:p[k+'_synced_at']??p[k+'_captured_at']??p[k+'_last_seen_at']??null})).filter(s=>s.ppd!==null||s.mpr!==null);
}

export function authorizedProfiles(scopes){
 const out=new Map();
 for(const {org,state} of scopes){
  if(!state)continue;
  for(const p of competitionProfiles(state)){
   // Only canonical, linked NEXUS IDs are shared across organizations.
   const key=p.ref?.startsWith('nexus:')?p.ref:org+'|'+p.key;
   const r=out.get(key)??{key,ref:p.ref,name:p.name,matches:0,events:0,darts01:0,points01:0,dartsCricket:0,marksCricket:0,organizations:[]};
   if(!r.organizations.includes(org))r.organizations.push(org);
   for(const k of ['matches','events','darts01','points01','dartsCricket','marksCricket'])r[k]+=p[k];
   out.set(key,r);
  }
 }
 return [...out.values()].map(r=>({...r,ppd:r.darts01?r.points01/r.darts01:null,mpr:r.dartsCricket?r.marksCricket*3/r.dartsCricket:null})).sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
}
// Median is a descriptive cross-source indicator, not a calibrated rating.
// Unknown sample units or overlapping data sources are not assigned invented weights.
export function evidenceSummary(p){
 const sources=sourceEvidence(p);
 const summarize=k=>{
  const v=sources.map(s=>s[k]).filter(x=>x!==null).sort((a,b)=>a-b);
  if(!v.length)return {estimate:null,min:null,max:null,count:0};
  const i=Math.floor(v.length/2);return {estimate:v.length%2?v[i]:(v[i-1]+v[i])/2,min:v[0],max:v.at(-1),count:v.length};
 };
 return {ppd:summarize('ppd'),mpr:summarize('mpr'),sources};
}
