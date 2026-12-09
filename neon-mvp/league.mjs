import {entrants,entry,matchRules} from './engine.mjs';
export function fixtureDate(e,m){
 if(!e.date||!e.leagueSheet?.roundIntervalDays||!Number.isInteger(m.round)||m.round<1)return null;
 const d=new Date(e.date+'T00:00:00Z');if(Number.isNaN(d.valueOf()))return null;d.setUTCDate(d.getUTCDate()+(m.round-1)*e.leagueSheet.roundIntervalDays);return d.toISOString().slice(0,10);
}
export function validateLeagueSheet(sheet,plan,mode){
 if(sheet===undefined)return true;
 return mode==='League'&&!!sheet&&typeof sheet.playAll==='boolean'&&Number.isInteger(sheet.winPoints)&&sheet.winPoints>=1&&sheet.winPoints<=100&&Array.isArray(sheet.lineupSizes)&&(sheet.roundIntervalDays===undefined||Number.isInteger(sheet.roundIntervalDays)&&sheet.roundIntervalDays>=1&&sheet.roundIntervalDays<=90)&&sheet.lineupSizes.length===plan.length&&sheet.lineupSizes.every(n=>Number.isInteger(n)&&n>=1&&n<=5);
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
