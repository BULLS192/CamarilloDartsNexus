const clean=(v,n)=>{if(typeof v!=='string'||v.length>n||/[\x00-\x1f]/.test(v))throw Error('Invalid venue submission field');return v.trim();};
const platforms=['BullShooter','DARTSLIVE','PHOENIX'];
export function venueProposal(input){
 const target=clean(input.target??'',150),name=clean(input.name??'',150),address1=clean(input.address1??'',300),city=clean(input.city??'',300),postal=clean(input.postal??'',10),details=clean(input.details??'',1000),website=clean(input.website??'',300),model=clean(input.model??'',150),platform=input.platform??'';
 if(!target&&(!name||!address1||!city||!/^\d{5}(-\d{4})?$/.test(postal)))throw Error('A new venue requires name, street, city and ZIP code.');
 if(!details||details.length<5||platform&&!platforms.includes(platform)||website&&!/^https?:\/\/[^\s]+$/i.test(website))throw Error('Enter evidence or a description of the change, and valid equipment and website details.');
 if(postal&&!/^\d{5}(-\d{4})?$/.test(postal))throw Error('Invalid ZIP code.');
 return {target,name,address1,city,postal,website,platform,model,details};
}
export function publicVenue(l){const {contactName,email,notes,geocode,...rest}=l;return {...rest,phone:'',boards:l.boards.map(b=>({id:b.id,label:b.label,dartType:b.dartType,type:b.type,manufacturer:b.manufacturer,model:b.model,platform:b.platform,enabled:b.enabled}))};}
export function applyVenueProposal(locations,p,id){
 if(!p.target){return [...locations,{id,name:p.name,address1:p.address1,address2:'',city:p.city,state:'TX',postal:p.postal,country:'USA',website:p.website,contactName:'',phone:'',email:'',notes:'',active:true,inventoryKnown:false,boards:[],reportedPlatforms:p.platform?[p.platform]:[],reportedModels:p.model?[p.model]:[]}];}
 if(!locations.some(l=>l.id===p.target))throw Error('Venue no longer exists.');
 return locations.map(l=>{if(l.id!==p.target)return l;const n={...l};for(const k of ['name','address1','city','postal','website'])if(p[k])n[k]=p[k];const changed=['address1','city','postal'].some(k=>l[k]!==n[k]);if(changed){delete n.latitude;delete n.longitude;delete n.geocode;}n.verification={...l.verification};if(changed||n.name!==l.name)delete n.verification.address;if(p.platform){n.reportedPlatforms=[...new Set([...(l.reportedPlatforms??[]),p.platform])];delete n.verification.equipment;}if(p.model){n.reportedModels=[...new Set([...(l.reportedModels??[]),p.model])];delete n.verification.equipment;}return n;});
}
export function verifyVenue(locations,id,scope,date){if(!['address','equipment'].includes(scope))throw Error('Invalid verification scope');if(!locations.some(l=>l.id===id))throw Error('Venue not found');return locations.map(l=>l.id!==id?l:{...l,verification:{...l.verification,[scope]:date}});}
export function preserveVerification(previous,next){return next.every(l=>Object.entries(l.verification??{}).every(([k,v])=>previous.find(x=>x.id===l.id)?.verification?.[k]===v));}
