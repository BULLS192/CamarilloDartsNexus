import {entrants,entry,matchRules} from './engine.mjs';
export function fixtureDate(e,m){
 if(e.fixtureOverrides?.[m.id])return e.fixtureOverrides[m.id].date||null;
 if(!e.date||!e.leagueSheet?.roundIntervalDays||!Number.isInteger(m.round)||m.round<1)return null;
 const d=new Date(e.date+'T00:00:00Z');if(Number.isNaN(d.valueOf()))return null;d.setUTCDate(d.getUTCDate()+(m.round-1)*e.leagueSheet.roundIntervalDays);return d.toISOString().slice(0,10);
}
export function validateLeagueSheet(sheet,plan,mode){
 if(sheet===undefined)return true;
 return mode==='League'&&!!sheet&&typeof sheet.playAll==='boolean'&&(sheet.handicapMode===undefined||['none','manual_start'].includes(sheet.handicapMode))&&Number.isInteger(sheet.winPoints)&&sheet.winPoints>=1&&sheet.winPoints<=100&&Array.isArray(sheet.lineupSizes)&&(sheet.roundIntervalDays===undefined||Number.isInteger(sheet.roundIntervalDays)&&sheet.roundIntervalDays>=1&&sheet.roundIntervalDays<=90)&&sheet.lineupSizes.length===plan.length&&sheet.lineupSizes.every(n=>Number.isInteger(n)&&n>=1&&n<=5);
}
export function validateLineup(e,m,lineup){
 if(!e.leagueSheet)return lineup===undefined;
 const sizes=e.leagueSheet.lineupSizes,ids=entrants(e,m),rosters=ids.map(id=>entry(e,id)?.members??[]);
 return Array.isArray(lineup)&&lineup.length===sizes.length&&lineup.every((set,i)=>Array.isArray(set)&&set.length===2&&set.every((side,p)=>Array.isArray(side)&&side.length===sizes[i]&&new Set(side).size===side.length&&side.every(n=>Number.isInteger(n)&&n>=0&&n<rosters[p].length)));
}
export function setLineup(e,m,index){
 const rosters=entrants(e,m).map(id=>entry(e,id)?.members??[]);
 return e.leagueSheet&&m.lineup?m.lineup[index].map((side,p)=>side.map(i=>rosters[p][i])):rosters;
}
export function nextThrower(e,m,side){
 const index=(m.completedGames??[]).length,players=setLineup(e,m,index)[side]??[];
 if(!players.length)return null;
 const visits=m.game?.history.filter(h=>h.result.player===side).length??0;
 return players[visits%players.length];
}
export function playerStatistics(e,m){
 const out=new Map(),games=[...(m.completedGames??[]),...(m.game?[m.game]:[])];
 for(let i=0;i<games.length;i++){
  const g=games[i],lineup=setLineup(e,m,i),counts=[0,0];
  for(const h of g.history){const side=h.result.player,players=lineup[side];if(!players.length)continue;const player=players[counts[side]++%players.length],k=side+'|'+player,r=out.get(k)??{side,player,darts01:0,points01:0,dartsCricket:0,marksCricket:0};if(g.rules.game==='01'){r.darts01+=h.result.used;r.points01+=h.result.scored;}else{r.dartsCricket+=h.result.used;r.marksCricket+=h.result.scored;}out.set(k,r);}
 }
 return [...out.values()].map(r=>({...r,ppd:r.darts01?r.points01/r.darts01:null,mpr:r.dartsCricket?r.marksCricket*3/r.dartsCricket:null}));
}

const validFixtureDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function fixtureSchedule(e,m){return e.fixtureOverrides?.[m.id]??{date:fixtureDate(e,m)||'',startTime:e.startTime||''};}
export function validateFixtureOverrides(e){
 if(e.fixtureOverrides===undefined)return true;
 const o=e.fixtureOverrides;if(e.mode!=='League'||!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length>e.matches.length)return false;
 return Object.entries(o).every(([id,v])=>e.matches.some(m=>m.id===id)&&v&&typeof v==='object'&&Object.keys(v).length===2&&validFixtureDate(v.date)&&typeof v.startTime==='string'&&(v.startTime===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(v.startTime)));
}
export function canReschedule(m){return !m.result&&!m.game&&!m.board&&!m.completedGames?.length;}
export function setFixtureSchedule(e,m,date,startTime){
 if(e.mode!=='League'||!e.matches.includes(m)||!canReschedule(m))throw Error('Only unstarted and unassigned league fixtures may be rescheduled.');
 const next={...e,fixtureOverrides:{...(e.fixtureOverrides??{})}};
 if(date)next.fixtureOverrides[m.id]={date,startTime};else delete next.fixtureOverrides[m.id];
 if(!validateFixtureOverrides(next))throw Error('Enter a valid fixture date and start time.');
 e.fixtureOverrides=next.fixtureOverrides;
}
export function validateFixtureTransition(old,next,same){
 for(const m of old.matches){
  const n=next.matches.find(x=>x.id===m.id);
  if((!canReschedule(m)||!n||!canReschedule(n))&&!same(old.fixtureOverrides?.[m.id],next.fixtureOverrides?.[m.id]))return false;
 }
 return true;
}

export function validateHandicaps(e,handicaps){
 if((e.mode!=='League'&&e.kind!=='league_playoff')||e.leagueSheet?.handicapMode!=='manual_start')return handicaps===undefined;
 const plan=matchRules(e);
 return Array.isArray(handicaps)&&handicaps.length===plan.length&&handicaps.every((h,i)=>plan[i].game==='cricket'?h===null:Array.isArray(h)&&h.length===2&&h.every(n=>Number.isInteger(n)&&n>=2&&n<=plan[i].start));
}
