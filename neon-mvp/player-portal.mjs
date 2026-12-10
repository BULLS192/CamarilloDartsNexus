import {entrants,entry,name} from './engine.mjs';
import {fixtureSchedule} from './league.mjs';
import {competitionProfiles} from './profiles.mjs';
export function ownPlayerView(state,nexusId){
 const ref='nexus:'+nexusId,events=[],matches=[],teams=[];
 for(const e of state?.events??[]){
  const own=new Set(e.entries.filter(x=>x.memberRefs?.includes(ref)).map(x=>x.id));
  if(!own.size)continue;
  if(e.mode==='League')for(const x of e.entries.filter(x=>own.has(x.id)))teams.push({competition:e.name,team:x.name,members:[...x.members]});
  events.push({id:e.id,name:e.name,mode:e.mode,date:e.date??'',venue:e.venue??'',status:e.matches.every(m=>m.result)?'Complete':'In progress'});
  for(const m of e.matches){
   const ids=entrants(e,m),side=ids.findIndex(id=>own.has(id));
   if(side<0||m.result?.bye||m.result?.skip)continue;
   const schedule=e.mode==='League'?fixtureSchedule(e,m):{date:e.date??'',startTime:e.startTime??''};
   matches.push({event:e.name,matchId:m.id,date:schedule.date,time:schedule.startTime,board:m.board??null,opponent:name(e,ids[1-side]),status:m.result?(m.result.winner===ids[side]?'Won':'Lost'):m.game?'Playing':m.board?'Board called':'Waiting'});
  }
 }
 const registrations=(state?.drafts??[]).filter(d=>!d.launchedEventId&&d.registrations.some(r=>r.playerRef===ref||r.memberRefs?.includes(ref))).map(d=>({name:d.name,date:d.date,venue:d.venue,checked:d.registrations.find(r=>r.playerRef===ref||r.memberRefs?.includes(ref)).checked}));
 const profile=competitionProfiles(state??{events:[]}).find(p=>p.ref===ref);
 return {events,matches,registrations,teams,stats:profile?{matches:profile.matches,ppd:profile.ppd,mpr:profile.mpr}:null};
}
