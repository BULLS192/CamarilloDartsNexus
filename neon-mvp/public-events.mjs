const clean=(v,n,label='Field')=>{if(typeof v!=='string'||v.length>n)throw Error(label+' is invalid or too long.');return v.trim()};
const safeUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}};
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v&&v>='2000-01-01'&&v<='2100-12-31';
const validTime=v=>!v||/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const amount=(v,label,max=100000,decimals=2)=>{if(v===''||v==null)return null;if(typeof v!=='string'&&typeof v!=='number')throw Error(label+' is invalid.');const n=Number(v),scale=10**decimals;if(!Number.isFinite(n)||n<0||n>max||Math.abs(n*scale-Math.round(n*scale))>0.0001)throw Error(label+' must be between 0 and '+max+'.');return n};
const draws=['','Blind draw','Modified blind draw','Singles','Bring your own partner','Fixed doubles','Triples','Team','Other'];
const formats=['','Double elimination','Single elimination','Round robin','Other'];
export function validateListing(x,locations){
 const locationId=clean(x.locationId,150,'Venue'),title=clean(x.title,150,'Title'),date=clean(x.date,10,'First date'),time=clean(x.time??'',5,'Darts fly time'),rawSource=clean(x.source??'',1000,'Source URL'),source=rawSource?safeUrl(rawSource):null,details=clean(x.details??'',1000,'Public notes');
 if(!locations.some(l=>l.id===locationId&&l.active))throw Error('Choose an active NEXUS venue.');
 if(!title||!validDate(date)||!validTime(time)||!['once','weekly','monthly'].includes(x.recurrence)||!['steel','soft','unknown'].includes(x.dartType))throw Error('Check title, first date, darts fly time, recurrence and dart type.');
 if(rawSource&&!source)throw Error('Enter a valid HTTPS announcement link or leave it blank.');
 const signupTime=clean(x.signupTime??'',5,'Sign-up time'),endDate=clean(x.endDate??'',10,'End date');
 if(!validTime(signupTime)||endDate&&(!validDate(endDate)||endDate<date))throw Error('Check sign-up time and recurrence end date.');
 const drawType=clean(x.drawType??'',80,'Draw type'),format=clean(x.format??'',80,'Tournament format'),organizer=clean(x.organizer??'',150,'Organizer'),drawOther=clean(x.drawOther??'',100,'Custom draw type'),formatOther=clean(x.formatOther??'',100,'Custom format');
 if(!draws.includes(drawType)||!formats.includes(format)||drawType==='Other'&&!drawOther||format==='Other'&&!formatOther)throw Error('Choose valid draw and format values; specify custom types when Other is selected.');
 const repeatEvery=amount(x.repeatEvery??1,'Repeat interval',2,0);if(![1,2].includes(repeatEvery))throw Error('Repeat every one or two weeks.');
 const skipped=clean(x.skipDates??'',1500,'Cancelled dates').split(/[,\s]+/).filter(Boolean);if(skipped.length>100||skipped.some(d=>!validDate(d)||d<date||endDate&&d>endDate))throw Error('Use valid cancelled dates within the series date range.');
 const options={signupTime:signupTime||null,endDate:endDate||null,repeatEvery:x.recurrence==='weekly'?repeatEvery:1,skipDates:[...new Set(skipped)].sort(),drawType,drawOther:drawType==='Other'?drawOther:'',format,formatOther:format==='Other'?formatOther:'',organizer,
 barMatch:amount(x.barMatch,'Bar match multiplier',100,4),barMatchCap:amount(x.barMatchCap,'Bar match cap'),barAdd:amount(x.barAdd,'Bar add'),moneyAdded:amount(x.moneyAdded,'Other added money'),honeyPot:amount(x.honeyPot,'Honey pot'),honeyWomen:amount(x.honeyWomen,'Minimum female participants',1000,0),bounty:amount(x.bounty,'Bounty'),extras:clean(x.extras??'',1000,'Other pots and conditions')};
 return {locationId,title,date,time:time||null,source,details,fee:amount(x.fee,'Entry fee'),recurrence:x.recurrence,dartType:x.dartType,options};
}
export function publicListings(rows,locations){
 const map=new Map(locations.filter(l=>l.active).map(l=>[l.id,l]));
 return rows.flatMap(r=>{const l=map.get(r.location_id);if(!l)return [];const o=r.event_options??{};
 const options=Object.fromEntries(['signupTime','endDate','repeatEvery','skipDates','drawType','drawOther','format','formatOther','organizer','barMatch','barMatchCap','barAdd','moneyAdded','honeyPot','honeyWomen','bounty','extras'].filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
 return [{id:r.id,title:r.title,first_date:r.first_date,start_time:r.start_time?.slice(0,5)??null,recurrence:r.recurrence,dart_type:r.dart_type,entry_fee:r.entry_fee,source_url:safeUrl(r.source_url),details:r.details,options,venue:{id:l.id,name:l.name,address:[l.address1,l.address2,l.city,l.state,l.postal].filter(Boolean).join(', '),city:l.city,latitude:typeof l.latitude==='number'&&Number.isFinite(l.latitude)&&Math.abs(l.latitude)<=90&&typeof l.longitude==='number'&&Number.isFinite(l.longitude)&&Math.abs(l.longitude)<=180?l.latitude:null,longitude:typeof l.latitude==='number'&&Number.isFinite(l.latitude)&&Math.abs(l.latitude)<=90&&typeof l.longitude==='number'&&Number.isFinite(l.longitude)&&Math.abs(l.longitude)<=180?l.longitude:null}}]});
}
