// Presentation-only helpers. No writes, access expansion or competition rule changes.
export function navigation(access,mode){
 const manager=Boolean(access?.manager),modes=access?.modes??[];
 return [
 ['Workspace',[['home','Dashboard'],['my-player','My player profile'],['community-events','Events calendar'],['calendar','Competition calendar']]],
 ['Competitions',[...modes.map(m=>['competition-'+m,m==='League'?'Leagues':'Tournaments']),['create','Create competition'],['director','Registration'],...(mode==='Tournament'?[['series','Championships'],['major','Major events']]:[])]],
 ['Match operations',[['overview','Match center'],['boards','Board control']]],
 ['Directory',[['directory','Players & records'],['profiles','Player statistics'],...(manager?[['locations','Locations']]:[])]],
 ...(manager?[['Management',[['admin','Administration'],['audit','Backup & recovery'],['sandbox','Sandbox training']]]]:[])
 ];
}
export function dashboardSummary(state){
 const events=state.events??[],drafts=(state.drafts??[]).filter(d=>!d.launchedEventId);
 const matches=events.flatMap(e=>e.matches??[]);
 return {active:events.filter(e=>e.matches.some(m=>!m.result)).length,live:matches.filter(m=>m.game&&!m.result).length,assigned:matches.filter(m=>m.board&&!m.result).length,registrations:drafts.reduce((n,d)=>n+d.registrations.length,0),drafts:drafts.length,locations:(state.locations??[]).filter(l=>l.active).length};
}
export function registrationSummary(d){
 const checked=d.registrations.filter(r=>r.checked),unpaid=checked.filter(r=>d.fee>0&&!r.paid),paidAbsent=d.registrations.filter(r=>d.fee>0&&r.paid&&!r.checked),size=d.draw==='blind3'?3:d.draw==='blind'?2:1,minimum=size*2;
 return {total:d.registrations.length,checked:checked.length,unpaid:unpaid.length,paidAbsent:paidAbsent.length,fee:checked.filter(r=>r.paid).reduce((n,r)=>n+r.members.length*d.fee,0),minimum,ready:checked.length>=minimum&&checked.length%size===0&&!unpaid.length&&!paidAbsent.length};
}
export function matchFilter(m,status,ready){if(status==='all')return true;if(status==='live')return !!m.game&&!m.result;if(status==='ready')return !!ready&&!m.board&&!m.result;if(status==='assigned')return !!m.board&&!m.result;if(status==='complete')return !!m.result&&!m.result.bye&&!m.result.skip;return false;}
export function calendarFilter(rows,mode,query){const q=String(query??'').trim().toLowerCase();return rows.filter(r=>(mode==='all'||r.mode===mode)&&(!q||[r.name,r.venue,r.date,r.status].some(v=>String(v??'').toLowerCase().includes(q))));}
export function calendarMonth(rows,month){if(!/^\d{4}-\d{2}$/.test(month))return [];const [y,m]=month.split('-').map(Number);if(m<1||m>12)return [];const first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate(),offset=first.getUTCDay();return [...Array(offset).fill(null),...Array.from({length:days},(_,i)=>{const date=month+'-'+String(i+1).padStart(2,'0');return {date,day:i+1,rows:rows.filter(r=>r.date===date)};})];}

export function calendarPeriod(rows,day,period){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||!['day','week'].includes(period))return [];
 const start=new Date(day+'T00:00:00Z');if(period==='week')start.setUTCDate(start.getUTCDate()-start.getUTCDay());
 return Array.from({length:period==='week'?7:1},(_,i)=>{const date=new Date(start);date.setUTCDate(date.getUTCDate()+i);const key=date.toISOString().slice(0,10);return {date:key,rows:rows.filter(r=>r.date===key)};});
}

export function hasUnsubmittedScore(mode,total,darts){return mode==='total'?String(total??'').trim()!=='':Array.isArray(darts)&&darts.length>0;}
export function scoreRefreshDecision({sameContext,dirty,oldVersion,newVersion,available}){
 if(!sameContext||dirty)return 'defer';
 return !available||oldVersion!==newVersion?'render':'adopt';
}
export function boardStatus({occupied,reserved,enabled,active}){return occupied?'occupied':reserved?'reserved':enabled&&active!==false?'available':'unavailable';}
