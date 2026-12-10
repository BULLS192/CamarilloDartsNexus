import {entrants,name,champion,standings} from './engine.mjs';
const modes=['Tournament','League'];
export function accessPolicy(roles){
 const r=new Set(roles??[]),manager=r.has('owner')||r.has('admin');
 const writable=manager?modes:modes.filter(m=>r.has(m==='Tournament'?'tournament_director':'league_director'));
 return {manager,owner:r.has('owner'),modes:[...writable],readOnly:writable.length===0,scorer:r.has('scorer'),captain:r.has('captain')};
}
export function canManageMode(access,mode){return access.modes.includes(mode)}
export function blankWorkspace(org,mode='Tournament'){return {version:1,org,mode,events:[],series:{},seriesPolicies:{},boards:{},locations:[],drafts:[],templates:[],majorEvents:[],selected:null}}
export function viewerEvent(e){
 return {id:e.id,name:e.name,mode:e.mode,date:e.date??'',division:e.division??'',venue:e.venue??'',champion:champion(e)?name(e,champion(e)):null,matches:e.matches.map(m=>{
  const ids=entrants(e,m),g=m.game;
  return {id:m.id,stage:m.stage,round:m.round,players:ids.map(id=>id?name(e,id):'TBD'),result:m.result?.skip?'Not required':m.result?.bye?'Bye':m.result?.winner?name(e,m.result.winner)+(m.result.concession?' advanced by concession':m.result.walkover==='event_withdrawal'?' advanced — opponent withdrew':m.result.walkover?' advanced by walkover':' won'):null,board:m.board??null,score:g?{game:g.rules.game,remaining:g.leg.remaining,points:g.leg.points,marks:g.leg.marks,legs:g.legs,turn:g.winner===null?g.leg.turn:null}:null};
 }),standings:e.mode==='League'?standings(e).map(r=>({name:r.name,played:r.played,wins:r.wins,losses:r.losses,points:r.points})):[]};
}
export function projectWorkspace(state,org,access){
 const s=state??blankWorkspace(org,access.modes[0]??'Tournament');
 if(access.manager)return state??null;
 if(access.readOnly&&access.scorer)return scorerWorkspace(s,org);
 if(access.readOnly)return {version:1,org,mode:'Tournament',events:s.events.map(viewerEvent),selected:null};
 const mode=canManageMode(access,s.mode)?s.mode:access.modes[0],events=s.events.filter(e=>canManageMode(access,e.mode));
 return {...blankWorkspace(org,mode),mode,events,selected:events.some(e=>e.id===s.selected)?s.selected:null,
 boards:s.boards??{},locations:(s.locations??[]).map(l=>({...l,contactName:'',phone:'',email:'',notes:''})),
 drafts:(s.drafts??[]).filter(d=>canManageMode(access,d.mode)),templates:(s.templates??[]).filter(t=>canManageMode(access,t.config.mode)),
 series:canManageMode(access,'Tournament')?s.series??{}:{},seriesPolicies:canManageMode(access,'Tournament')?s.seriesPolicies??{}:{},majorEvents:canManageMode(access,'Tournament')?s.majorEvents??[]:[]};
}
export function mergeWorkspace(previous,incoming,org,access,same){
 if(!incoming||incoming.org!==org||access.readOnly)throw Error('No write access to this organization.');
 if(access.manager)return incoming;
 const old=previous??blankWorkspace(org,access.modes[0]),visible=projectWorkspace(old,org,access);
 if(!canManageMode(access,incoming.mode)||!Array.isArray(incoming.events)||!Array.isArray(incoming.drafts)||!Array.isArray(incoming.templates)||incoming.events.some(e=>!canManageMode(access,e.mode))||incoming.drafts.some(d=>!canManageMode(access,d.mode))||incoming.templates.some(t=>!canManageMode(access,t.config.mode)))throw Error('Competition mode is outside your director role.');
 if(!same(incoming.locations??[],visible.locations)||!same(incoming.boards??{},visible.boards))throw Error('Only organization management can change shared location or board settings.');
 if(!canManageMode(access,'Tournament')&&(!same(incoming.series??{},visible.series)||!same(incoming.seriesPolicies??{},visible.seriesPolicies)||!same(incoming.majorEvents??[],visible.majorEvents)))throw Error('Tournament series are outside your director role.');
 // Preserve all records in other modes and all unprojected private fields.
 return {...old,mode:incoming.mode,selected:incoming.selected,
 events:[...old.events.filter(e=>!canManageMode(access,e.mode)),...incoming.events],
 drafts:[...(old.drafts??[]).filter(d=>!canManageMode(access,d.mode)),...incoming.drafts],
 templates:[...(old.templates??[]).filter(t=>!canManageMode(access,t.config.mode)),...incoming.templates],
 ...(canManageMode(access,'Tournament')?{series:incoming.series??{},seriesPolicies:incoming.seriesPolicies??{},majorEvents:incoming.majorEvents??[]}:{} )};
}

export function canScore(access,e,m,action){return !!e&&(canManageMode(access,e.mode)||!!access.scorer&&!!m?.board&&!!m.game&&['visit','undo','confirm'].includes(action));}
export function scorerWorkspace(s,org){
 // Only board operations, names and scoring state. Never include registrations, finances, contacts or identity references.
 return {...blankWorkspace(org),events:s.events.filter(e=>e.matches.some(m=>m.board&&!m.result&&m.game)).map(e=>({
 id:e.id,name:e.name,org,mode:e.mode,format:e.format,venue:e.venue,locationId:e.locationId,rules:e.rules,matchPlan:e.matchPlan,leagueSheet:e.leagueSheet,
 entries:e.entries.map(x=>({id:x.id,name:x.name,members:[...x.members]})),
 matches:e.matches.map(m=>({id:m.id,stage:m.stage,round:m.round,a:m.a,b:m.b,result:m.result,board:m.board,commandVersion:m.commandVersion,...(m.board&&!m.result&&m.game?{game:m.game,completedGames:m.completedGames,lineup:m.lineup,handicaps:m.handicaps}:{})}))
 })),locations:(s.locations??[]).map(l=>({id:l.id,name:l.name,active:l.active,boards:l.boards.map(b=>({id:b.id,label:b.label,dartType:b.dartType,enabled:b.enabled}))}))};
}
