import {standings,entry,matchRules} from './engine.mjs';
const equalRoster=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const sameRules=(a,b)=>['game','start','in','out','cricket','best'].every(k=>a[k]===b[k]);
export function playoffTeams(season,count){
 if(!season||season.mode!=='League'||!season.matches.length||season.matches.some(m=>!m.result))throw Error('Complete every league fixture before creating playoffs.');
 if(!Number.isInteger(count)||count<2||count>season.entries.length)throw Error('Invalid number of playoff teams.');
 const rows=standings(season),a=rows[count-1],b=rows[count];
 if(b&&a.points===b.points&&a.legsFor-a.legsAgainst===b.legsFor-b.legsAgainst)throw Error('A tie at the qualification cutoff requires a tiebreak decision.');
 return rows.slice(0,count).map(r=>entry(season,r.id));
}
export function makePlayoffDraft(state,season,count,format,uid){
 if(!['single','double'].includes(format))throw Error('Choose a supported elimination format.');
 if((state.drafts??[]).some(d=>d.sourceLeagueId===season.id)||state.events.some(e=>e.sourceLeagueId===season.id))throw Error('A playoff already exists for this season.');
 const teams=playoffTeams(season,count),plan=matchRules(season);
 const leagueSheet=season.leagueSheet?{...season.leagueSheet,lineupSizes:[...season.leagueSheet.lineupSizes]}:{playAll:false,winPoints:2,lineupSizes:plan.map(()=>1),handicapMode:'none'};
 return {id:uid(),name:(season.name+' — Playoffs').slice(0,120),mode:'Tournament',kind:'league_playoff',draw:'fixed',seeding:'seeded',format,equipment:season.equipment??'Steel tip',fee:0,added:0,deduction:0,matchPlan:structuredClone(plan),leagueSheet,venue:season.venue??'',date:'',startTime:'',series:'',division:season.division??'',locationId:season.locationId??null,sourceLeagueId:season.id,playoffCount:count,registrations:teams.map(t=>({id:uid(),label:t.name,members:[...t.members],...(t.memberRefs?{memberRefs:[...t.memberRefs]}:{}),checked:false,paid:false})),launchedEventId:null};
}
export function validatePlayoffs(state){
 try{
  const drafts=(state.drafts??[]).filter(d=>d.kind==='league_playoff'),events=state.events.filter(e=>e.kind==='league_playoff'),seen=new Set();
  for(const d of drafts){
   if(seen.has(d.sourceLeagueId))return false;seen.add(d.sourceLeagueId);
   const season=state.events.find(e=>e.id===d.sourceLeagueId),teams=playoffTeams(season,d.playoffCount),plan=matchRules(season);
   if(d.registrations.length!==teams.length||d.registrations.some((r,i)=>r.label!==teams[i].name||!equalRoster(r.members,teams[i].members)||r.playerRef!==undefined||JSON.stringify(r.memberRefs??null)!==JSON.stringify(teams[i].memberRefs??null)))return false;
   if(d.matchPlan.length!==plan.length||d.matchPlan.some((r,i)=>!sameRules(r,plan[i])))return false;
   const s=season.leagueSheet,ds=d.leagueSheet;
   if(!ds||s&&(s.playAll!==ds.playAll||s.winPoints!==ds.winPoints||s.handicapMode!==ds.handicapMode||s.roundIntervalDays!==ds.roundIntervalDays||!equalRoster(s.lineupSizes,ds.lineupSizes)))return false;
   if(d.launchedEventId){const e=events.find(x=>x.id===d.launchedEventId);if(!e||e.sourceLeagueId!==d.sourceLeagueId||e.playoffCount!==d.playoffCount||e.entries.length!==teams.length||e.entries.some((r,i)=>r.name!==teams[i].name||!equalRoster(r.members,teams[i].members)))return false;}
  }
  return events.every(e=>drafts.some(d=>d.id===e.draftId&&d.launchedEventId===e.id));
 }catch{return false;}
}
