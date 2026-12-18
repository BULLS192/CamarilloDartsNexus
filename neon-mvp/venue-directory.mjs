// Imported venue records are discovery-only; configured board inventory remains authoritative.
const norm=x=>String(x??'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const publicAddress=r=>[r.address1,r.address2,r.city,r.state,r.postal,'USA'].filter(Boolean).join(', ');
const platformName=x=>({bullshooter:'BullShooter',dartslive:'DARTSLIVE',phoenix:'PHOENIX'}[x]??x);
export function mapsLink(r){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([r.name,publicAddress(r)].join(', '));}
export function directoryVenues(locations,imported){
 const sources=new Map(imported.filter(v=>v.research?.global_location_id).map(v=>[v.research.global_location_id,v]));
 const configured=locations.map(l=>{const v=sources.get(l.id)??imported.find(x=>x.id===l.id),known=l.inventoryKnown!==false||l.boards.length>0,steel=known?l.boards.filter(b=>b.dartType==='Steel tip').length:null,soft=known?l.boards.filter(b=>b.dartType==='Soft tip').length:null,boardPlatforms=[...new Set(l.boards.map(b=>b.platform).filter(Boolean))],reportedPlatforms=[...new Set([...(l.reportedPlatforms??[]),...(v?.platforms??[]).map(platformName)])].filter(p=>!boardPlatforms.includes(p));return {...l,kind:'configured',steel,soft,capacity:known?steel+soft:null,enabled:l.active?l.boards.filter(b=>b.enabled).length:0,platforms:[...boardPlatforms,...reportedPlatforms],boardPlatforms,reportedPlatforms,typeEvidence:known?'Configured inventory':'Board count unknown',research:v?.research??{},latitude:l.latitude??v?.latitude??null,longitude:l.longitude??v?.longitude??null};});
 const discovery=imported.filter(v=>!locations.some(l=>l.id===v.id||v.research?.global_location_id===l.id||norm(l.name)===norm(v.name)&&norm(l.address1)===norm(v.address_line1))).map(v=>{const reported=v.research?.reported_boards,platforms=(v.platforms??[]).map(platformName),steel=reported?.steel??null,soft=reported?.soft??null;return {id:v.id,name:v.name,kind:'directory',active:v.status==='active',address1:v.address_line1,address2:v.address_line2,city:v.city,state:v.state,postal:v.postal_code,phone:v.research?.public_phone??'',email:'',website:v.website_url??'',notes:v.research?.notes??'',research:v.research??{},steel,soft,capacity:Number.isInteger(steel)&&Number.isInteger(soft)?steel+soft:null,enabled:null,platforms,typeEvidence:reported?'Published capacity (not configured)':platforms.length?'Historical platform listing':'Unverified equipment',latitude:v.latitude,longitude:v.longitude};});
 return [...configured,...discovery];
}
export function matchesVenue(v,f){
 const q=String(f.query??'').trim().toLowerCase(),types=f.equipment??'all',softHint=v.platforms.some(p=>['BullShooter','DARTSLIVE','PHOENIX'].includes(p));
 const steel=v.steel>0,soft=v.soft>0||softHint;
 if(q&&![v.name,v.address1,v.address2,v.city,v.state,v.postal,...v.platforms].some(x=>String(x??'').toLowerCase().includes(q)))return false;
 if(types==='steel'&&!steel||types==='soft'&&!soft||types==='both'&&!(steel&&soft)||types==='unknown'&&(steel||soft))return false;
 if(f.city&&v.city!==f.city||f.kind&&v.kind!==f.kind||f.status==='active'&&!v.active||f.status==='inactive'&&v.active)return false;
 if(f.verification==='address'&&!v.verification?.address||f.verification==='equipment'&&!v.verification?.equipment||f.verification==='pending'&&v.verification?.address&&v.verification?.equipment)return false;
 if(f.platform&&!v.platforms.includes(f.platform)||f.capacity==='unknown'&&v.capacity!==null||f.capacity==='known'&&v.capacity===null)return false;
 const min=Number(f.minimum??0);if(min>0&&(v.capacity===null||v.capacity<min))return false;
 return true;
}
// Approximate municipality centers, never represented as individual venue coordinates.
const centers={'houston':[29.7604,-95.3698],'katy':[29.7858,-95.8245],'webster':[29.5377,-95.1183],'friendswood':[29.5294,-95.2010],'spring':[30.0799,-95.4172],'tomball':[30.0972,-95.6161],'new caney':[30.155,-95.221],'pasadena':[29.6911,-95.2091],'santa fe':[29.378,-95.1058],'crosby':[29.9119,-95.0621],'college station':[30.628,-96.3344],'highlands':[29.8188,-95.0560],'bridge city':[30.0208,-93.8457],'dayton':[30.0466,-94.8852],'pearland':[29.5636,-95.2860]};
export function venueMapGroups(rows){const grouped=new Map(),unmapped=[];for(const r of rows){const exact=r.latitude!=null&&r.longitude!=null&&Number.isFinite(Number(r.latitude))&&Number.isFinite(Number(r.longitude))&&Math.abs(Number(r.latitude))<=90&&Math.abs(Number(r.longitude))<=180;const point=exact?[Number(r.latitude),Number(r.longitude)]:r.state==='TX'?centers[String(r.city??'').toLowerCase()]:null;if(!point){unmapped.push(r);continue;}const key=exact?'venue:'+r.id:'city:'+r.city;if(!grouped.has(key))grouped.set(key,{point,exact,label:exact?r.name:r.city,venues:[]});grouped.get(key).venues.push(r);}return {groups:[...grouped.values()],unmapped};}
