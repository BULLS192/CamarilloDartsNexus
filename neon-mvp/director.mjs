import {validStartTime} from './major.mjs';
import {validateLeagueSheet} from './league.mjs';
import {validateRules,shuffle} from './engine.mjs';
const norm=s=>s.trim().toLowerCase();
const str=(s,n)=>typeof s==='string'&&s.length<=n;
const id=s=>str(s,150)&&s.length>0;
const safeMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const fail=m=>{throw Error(m)};
export const validPlayerRef=r=>typeof r==='string'&&r.length<=160&&/^(nexus|legacy):[^\s\x00-\x1f]+$/.test(r);
export function rosterFromText(text,draw,mode){
 const lines=String(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>384)fail('Use at most 384 registration rows.');
 const people=new Set(),labels=new Set();
 return lines.map((line,i)=>{
  const [head,...rest]=line.split('|'),label=draw==='fixed'?head.trim():line;
  const members=draw==='fixed'?rest.join('|').split(',').map(x=>x.trim()).filter(Boolean):[line];
  if(!label||label.length>512||labels.has(norm(label))||members.length<(mode==='League'?5:1)||members.length>128)fail('Invalid or duplicate registration: '+label);
  labels.add(norm(label));for(const p of members){if(p.length>200||people.has(norm(p)))fail('Duplicate or invalid player: '+p);people.add(norm(p))}
  return {id:'R'+(i+1),label,members,checked:false,paid:false};
 });
}
export function selectRegistrations(d){
 if(d.fee>0&&d.registrations.some(r=>r.paid&&!r.checked))fail('Check in or reverse the payment record for paid entrants who are not checked in.');
 const rows=d.registrations.filter(r=>r.checked);
 if(d.fee>0&&rows.some(r=>!r.paid))fail('Every checked-in registration must have its entry fee recorded before starting.');
 if(rows.length<2)fail('At least two checked-in registrations are required.');
 return rows;
}
export function makeEntries(rows,draw,seed,makeId,randomize=shuffle){
 let entries=[];
 if(['blind','blind3'].includes(draw)){
  const size=draw==='blind3'?3:2;
  if(rows.length%size)fail('Checked-in player count must be divisible by '+size+'.');
  const order=randomize(rows);
  for(let i=0;i<order.length;i+=size){const group=order.slice(i,i+size),members=group.flatMap(r=>r.members),refs=group.map(r=>r.playerRef??null);entries.push({id:makeId(),name:members.join(' / '),members,...(refs.some(Boolean)?{memberRefs:refs}:{})});}
 }else entries=rows.map(r=>({id:makeId(),name:r.label,members:[...r.members],...(r.memberRefs?{memberRefs:[...r.memberRefs]}:r.playerRef?{memberRefs:[r.playerRef]}:{})}));
 if(entries.length<2||entries.length>128)fail('Use 2–128 entries.');
 return seed==='random'?randomize(entries):entries;
}
export function validDate(d){return d===''||typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;}
export function updateDraftSchedule(d,date,startTime,location,venue){
 if(!d||d.launchedEventId||!validDate(date)||!validStartTime(startTime)||typeof venue!=='string'||venue.length>300)fail('Invalid or locked registration schedule.');
 return {...d,date,startTime,locationId:location,venue};
}
export function validateConfig(c){
 try{
  if(!c||!str(c.name,120)||!c.name.trim()||!['Tournament','League'].includes(c.mode)||!['singles','blind','blind3','fixed'].includes(c.draw)||!['random','seeded'].includes(c.seeding)||!['Steel tip','Soft tip'].includes(c.equipment))return false;
  if(c.mode==='League'?(c.draw!=='fixed'||c.format!=='roundrobin'||c.kind!=='league'):(!['single','double'].includes(c.format)||!['weekly','oneoff','qualifier','series_final','major','league_playoff'].includes(c.kind)))return false;
  if(![c.fee,c.added,c.deduction].every(safeMoney)||!Array.isArray(c.matchPlan)||![1,3,5,7,9].includes(c.matchPlan.length))return false;
  if(c.matchPlan.some(r=>r.startBySide!==undefined))return false;c.matchPlan.forEach(validateRules);if(!validateLeagueSheet(c.leagueSheet,c.matchPlan,c.kind==='league_playoff'?'League':c.mode))return false;
  if(!validStartTime(c.startTime)||!validDate(c.date))return false;
  if(!['venue','date','series','division'].every(k=>str(c[k],300))||!(c.locationId===null||id(c.locationId)))return false;
  if(c.kind==='league_playoff'){if(c.mode!=='Tournament'||c.draw!=='fixed'||c.seeding!=='seeded'||!id(c.sourceLeagueId)||!Number.isInteger(c.playoffCount)||c.playoffCount<2||c.playoffCount>128||!c.leagueSheet||c.fee!==0||c.added!==0||c.deduction!==0)return false;}else if(c.sourceLeagueId!==undefined||c.playoffCount!==undefined)return false;
  if(c.majorId!=null&&(c.kind!=='major'||!id(c.majorId)))return false;
  if(['qualifier','series_final'].includes(c.kind)&&(c.draw!=='singles'||!c.series.trim()))return false;
  return true;
 }catch{return false}
}
export function validateDirector(state){
 const drafts=state.drafts??[],templates=state.templates??[];
 if(!Array.isArray(drafts)||drafts.length>100||!Array.isArray(templates)||templates.length>100)return false;
 const seen=new Set();
 for(const d of drafts){
  if(!d||!id(d.id)||seen.has(d.id)||!validateConfig(d)||!Array.isArray(d.registrations)||d.registrations.length>384||!(d.launchedEventId===null||id(d.launchedEventId)))return false;
  seen.add(d.id);const ids=new Set(),names=new Set(),labels=new Set(),refs=new Set();
  for(const r of d.registrations){
   if(!r||!id(r.id)||ids.has(r.id)||!str(r.label,512)||!r.label.trim()||labels.has(norm(r.label))||typeof r.checked!=='boolean'||typeof r.paid!=='boolean'||!Array.isArray(r.members)||r.members.length<(d.mode==='League'?5:1)||r.members.length>128)return false;
   ids.add(r.id);labels.add(norm(r.label));
   if(r.playerRef!==undefined){if(d.draw==='fixed'||!validPlayerRef(r.playerRef)||refs.has(r.playerRef))return false;refs.add(r.playerRef);}
   if(r.memberRefs!==undefined){if(d.draw!=='fixed'||!Array.isArray(r.memberRefs)||r.memberRefs.length!==r.members.length)return false;for(const ref of r.memberRefs){if(ref===null)continue;if(!validPlayerRef(ref)||!ref.startsWith('nexus:')||refs.has(ref))return false;refs.add(ref);}}
   if(d.draw!=='fixed'&&(r.members.length!==1||r.members[0]!==r.label))return false;
   for(const p of r.members){if(!str(p,200)||!p.trim()||names.has(norm(p)))return false;names.add(norm(p))}
  }
  if(d.launchedEventId){
   const e=state.events.find(e=>e.id===d.launchedEventId);
   if(!e||e.draftId!==d.id||!validateLaunch(d,e))return false;
  }
 }
 for(const t of templates){if(!t||!id(t.id)||seen.has(t.id)||!str(t.label,120)||!t.label.trim()||!validateConfig(t.config)||t.config.kind==='league_playoff')return false;seen.add(t.id)}
 return state.events.every(e=>e.draftId===undefined||drafts.some(d=>d.id===e.draftId&&d.launchedEventId===e.id));
}
export function validateLaunch(d,e){
 try{
  for(const k of ['name','mode','draw','equipment','format','kind','fee','added','deduction','venue','date','startTime','series','division','locationId','majorId','sourceLeagueId','playoffCount'])if(d[k]!==e[k])return false;
  // JSON object key order is not significant (Postgres jsonb reorders keys).
  const ruleKeys=['game','start','in','out','cricket','best'];
  if(!Array.isArray(e.matchPlan)||d.matchPlan.length!==e.matchPlan.length||d.matchPlan.some((r,i)=>ruleKeys.some(k=>r[k]!==e.matchPlan[i][k])))return false;
  const a=d.leagueSheet,b=e.leagueSheet;if(Boolean(a)!==Boolean(b)||a&&(a.playAll!==b.playAll||a.winPoints!==b.winPoints||a.roundIntervalDays!==b.roundIntervalDays||a.handicapMode!==b.handicapMode||a.lineupSizes.length!==b.lineupSizes.length||a.lineupSizes.some((n,i)=>n!==b.lineupSizes[i])))return false;
  const rows=selectRegistrations(d),expected=rows.flatMap(r=>r.members).map(norm).sort(),actual=e.entries.flatMap(r=>r.members).map(norm).sort();
  if(expected.length!==actual.length||expected.some((p,i)=>p!==actual[i]))return false;
  const refs=new Map(rows.flatMap(r=>r.members.map((n,i)=>[norm(n),r.memberRefs?.[i]??r.playerRef??null])));
  for(const x of e.entries){if(x.memberRefs!==undefined&&(!Array.isArray(x.memberRefs)||x.memberRefs.length!==x.members.length))return false;if(x.members.some((n,i)=>(x.memberRefs?.[i]??null)!==refs.get(norm(n))))return false;}
  if(d.draw==='fixed'||d.draw==='singles'){
   if(e.entries.length!==rows.length||e.entries.some(x=>!rows.some(r=>r.label===x.name&&r.members.length===x.members.length&&r.members.every((p,i)=>p===x.members[i]))))return false;
  }else if(e.entries.some(x=>x.members.length!==(d.draw==='blind3'?3:2)||x.name!==x.members.join(' / ')))return false;
  return true;
 }catch{return false}
}
