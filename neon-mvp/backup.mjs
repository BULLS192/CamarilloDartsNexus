import {createHash} from 'node:crypto';
import {validateWorkspace} from './validation.mjs';
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
export function makeBackup(org,revision,locationRevision,state,createdAt=new Date().toISOString()){
 const payload={format:'nexus-workspace-backup',schema:1,organizationId:org.id,organization:org.name,revision,locationRevision,createdAt,state:JSON.parse(JSON.stringify(state))};
 return {...payload,sha256:digest(payload)};
}
export function inspectBackup(x,org){
 if(!x||x.format!=='nexus-workspace-backup'||x.schema!==1||x.organizationId!==org.id||x.organization!==org.name||!Number.isSafeInteger(x.revision)||x.revision<0||!Number.isSafeInteger(x.locationRevision)||x.locationRevision<1||typeof x.createdAt!=='string'||!Number.isFinite(Date.parse(x.createdAt)))throw Error('Backup format or organization does not match.');
 const {sha256,...payload}=x;
 if(typeof sha256!=='string'||digest(payload)!==sha256)throw Error('Backup checksum mismatch.');
 const isolated=JSON.parse(JSON.stringify(x.state));if(!validateWorkspace(isolated,org.name))throw Error('Backup workspace integrity check failed.');
 return {valid:true,revision:x.revision,locationRevision:x.locationRevision,createdAt:x.createdAt,sha256,events:isolated.events.length,drafts:(isolated.drafts??[]).length,locations:(isolated.locations??[]).length,confirmedMatches:isolated.events.reduce((n,e)=>n+e.matches.filter(m=>m.result&&!m.result.bye&&!m.result.skip).length,0)};
}
