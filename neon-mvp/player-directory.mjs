import {validPlayerRef} from './director.mjs';
export const normalizedName=x=>String(x??'').trim().replace(/\s+/g,' ').toLowerCase();
export function cleanPlayerName(x){const n=String(x??'').trim().replace(/\s+/g,' ');if(n.length<2||n.length>120||/[\x00-\x1f]/.test(n))throw Error('Enter a player name of 2–120 characters.');return n;}
export function playerAvailable(rows,p){return !!p?.name&&validPlayerRef(p.ref)&&!rows.some(r=>r.playerRef===p.ref||r.memberRefs?.includes(p.ref)||r.members.some(n=>normalizedName(n)===normalizedName(p.name)));}
export function addPlayer(rows,p,uid){if(!playerAvailable(rows,p))throw Error('This player or display name is already registered.');if(rows.length>=384)throw Error('Registration limit reached.');return [...rows,{id:uid(),label:p.name,members:[p.name],playerRef:p.ref,checked:false,paid:false}];}
export function addTeam(rows,name,players,mode,uid){name=String(name??'').trim();if(!name||name.length>512||/[\x00-\x1f]/.test(name)||rows.length>=384||players.length<(mode==='League'?5:1)||players.length>128||rows.some(r=>normalizedName(r.label)===normalizedName(name)))throw Error('Enter a unique team name and a valid roster. League teams need at least five players.');const refs=new Set(),names=new Set();for(const p of players){const n=normalizedName(p.name);if(!playerAvailable(rows,p)||refs.has(p.ref)||names.has(n))throw Error('A player is already registered or repeated in this roster.');refs.add(p.ref);names.add(n);}return [...rows,{id:uid(),label:name,members:players.map(p=>p.name),memberRefs:players.map(p=>p.ref),checked:false,paid:false}];}
export function combineRegistrations(a,b){const ids=new Set(),names=new Set(),labels=new Set(),refs=new Set();const rows=[...a,...b];if(rows.length>384)throw Error('Registration limit reached.');for(const r of rows){const label=normalizedName(r.label);if(labels.has(label)||ids.has(r.id))throw Error('Duplicate registration: '+r.label);labels.add(label);ids.add(r.id);for(const n of r.members){const k=normalizedName(n);if(names.has(k))throw Error('Player already registered: '+n);names.add(k);}for(const ref of (r.memberRefs??[r.playerRef]).filter(Boolean)){if(refs.has(ref))throw Error('Player ID already registered.');refs.add(ref);}}return rows;}

export function priorRosterSources(state,mode,draw,excludeId){
 return (state.drafts??[]).filter(d=>d.id!==excludeId&&d.mode===mode&&d.launchedEventId&&state.events.some(e=>e.id===d.launchedEventId)&&(draw==='fixed'?d.draw==='fixed':d.draw!=='fixed')).sort((a,b)=>(b.date??'').localeCompare(a.date??'')||b.name.localeCompare(a.name));
}
export function rosterRefs(source,draw){
 return [...new Set(source.registrations.filter(r=>r.checked).flatMap(r=>draw==='fixed'?(r.memberRefs?.length===r.members.length&&r.memberRefs.every(Boolean)?r.memberRefs:[]):r.playerRef?[r.playerRef]:[]))];
}
export function reuseRoster(rows,source,draw,mode,directory,uid){
 const byRef=new Map(directory.map(p=>[p.ref,p])),added=[],skipped=[];
 let next=[...rows];
 for(const r of source.registrations.filter(r=>r.checked)){
  try{
   const refs=draw==='fixed'?r.memberRefs:[r.playerRef];
   if(!Array.isArray(refs)||refs.length!==r.members.length||refs.some(ref=>!ref||!byRef.has(ref)))throw Error('Unlinked or unavailable player');
   const people=refs.map(ref=>byRef.get(ref));
   next=draw==='fixed'?addTeam(next,r.label,people,mode,uid):addPlayer(next,people[0],uid);
   added.push(next.at(-1));
  }catch(e){skipped.push({label:r.label,reason:e.message});}
 }
 return {rows:next,added,skipped};
}
export function addVisiblePlayers(rows,people,uid){
 let next=[...rows];const added=[];for(const p of people){if(!playerAvailable(next,p)||next.length>=384)continue;next=addPlayer(next,p,uid);added.push(p.ref);}return {rows:next,added};
}
