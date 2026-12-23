import {entrants,entry} from './engine.mjs';
import {playerStatistics,fixtureSchedule} from './league.mjs';
import {validateConfig,validDate} from './director.mjs';
export function playerMatchLog(state,key){
 const out=[];for(const e of state.events)for(const m of e.matches){
 if(!m.result||m.result.bye||m.result.skip||m.result.walkover||m.result.concession||!m.game)continue;
 const ids=entrants(e,m);for(const p of playerStatistics(e,m)){const x=entry(e,ids[p.side]),i=x.members.indexOf(p.player),ref=x.memberRefs?.[i]??null;if((ref||'guest:'+e.id+':'+x.id+':'+i)!==key)continue;
 out.push({eventId:e.id,matchId:m.id,event:e.name,date:e.mode==='League'?fixtureSchedule(e,m).date:e.date??'',mode:e.mode,opponent:entry(e,ids[1-p.side])?.name??'',won:m.result.winner===ids[p.side],...p});}}
 return out.sort((a,b)=>b.date.localeCompare(a.date)||a.event.localeCompare(b.event)||a.matchId.localeCompare(b.matchId));
}
export function calendarRows(state){
 const out=[];for(const d of state.drafts??[])if(!d.launchedEventId)out.push({id:d.id,draft:true,mode:d.mode,name:d.name,date:d.date||'',time:d.startTime||'',venue:d.venue||'',status:'Registration'});
 for(const e of state.events){if(e.mode==='League'){for(const m of e.matches){const s=fixtureSchedule(e,m);out.push({id:e.id,matchId:m.id,mode:e.mode,name:e.name+' · '+entrants(e,m).map(id=>entry(e,id)?.name??'TBD').join(' vs '),date:s.date,time:s.startTime,venue:e.venue||'',status:m.result?'Complete':m.game?'In progress':'Scheduled'});}}else out.push({id:e.id,mode:e.mode,name:e.name,date:e.date||'',time:e.startTime||'',venue:e.venue||'',status:e.matches.every(m=>m.result)?'Complete':'Launched'});}
 return out.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'99:99').localeCompare(b.time||'99:99')||a.name.localeCompare(b.name));
}
export function recurringDrafts(state,template,start,count,interval,makeId){
 const c=template?.config;if(!c||!validateConfig(c)||c.kind==='league_playoff'||c.kind==='series_final'||c.majorId||!validDate(start)||!start||!Number.isInteger(count)||count<1||count>26||!Number.isInteger(interval)||interval<1||interval>90)throw Error('Select a valid template, first date, and 1–26 occurrences at a 1–90 day interval.');
 const used=new Set([...state.events,...(state.drafts??[])].map(x=>x.mode+'|'+x.name.trim().toLowerCase()+'|'+x.date)),out=[];
 for(let i=0;i<count;i++){const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i*interval);const date=d.toISOString().slice(0,10),key=c.mode+'|'+c.name.trim().toLowerCase()+'|'+date;if(used.has(key))continue;used.add(key);out.push({...structuredClone(c),id:makeId(),date,registrations:[],launchedEventId:null});}
 if((state.drafts??[]).length+out.length>100)throw Error('Workspace draft limit reached.');return out;
}
