export function validateWorkspace(state,org){
  if(!state||typeof state!=='object'||state.version!==1||state.org!==org||!['Tournament','League'].includes(state.mode)||!Array.isArray(state.events)||state.events.length>100)return false;
  if(!state.boards||Array.isArray(state.boards)||typeof state.boards!=='object'||Object.keys(state.boards).some(k=>k!==org))return false;
  if(!state.series||Array.isArray(state.series)||typeof state.series!=='object'||Object.keys(state.series).some(k=>!k.startsWith(org+'|')))return false;
  const ids=new Set();
  for(const e of state.events){
    if(!e||e.org!==org||typeof e.id!=='string'||ids.has(e.id)||!['Tournament','League'].includes(e.mode)||typeof e.name!=='string'||e.name.length>120||!Array.isArray(e.entries)||e.entries.length<2||e.entries.length>128||!Array.isArray(e.matches)||e.matches.length>10000||!e.rules)return false;
    ids.add(e.id);
  }
  return state.selected===null||ids.has(state.selected);
}
