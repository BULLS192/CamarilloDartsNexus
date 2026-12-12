const clean=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error('Invalid field');return v.trim()};
const safeUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}};
export function validateListing(x,locations){
 const locationId=clean(x.locationId,150),title=clean(x.title,150),date=clean(x.date,10),time=clean(x.time??'',5),source=safeUrl(clean(x.source,1000)),details=clean(x.details??'',1000);
 if(!locations.some(l=>l.id===locationId&&l.active)||!title||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<'2000-01-01'||date>'2100-12-31'||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!source||!['once','weekly','monthly'].includes(x.recurrence)||!['steel','soft','unknown'].includes(x.dartType))throw Error('Check venue, date, time, recurrence, dart type and HTTPS announcement link.');
 const fee=x.fee===''||x.fee==null?null:Number(x.fee);if(fee!==null&&(!Number.isFinite(fee)||fee<0||fee>100000||Math.abs(fee*100-Math.round(fee*100))>0.0001))throw Error('Invalid entry fee');
 return {locationId,title,date,time:time||null,source,details,fee,recurrence:x.recurrence,dartType:x.dartType};
}
export function publicListings(rows,locations){
 const map=new Map(locations.filter(l=>l.active).map(l=>[l.id,l]));
 return rows.flatMap(r=>{const l=map.get(r.location_id),source=safeUrl(r.source_url);if(!l||!source)return [];
 return [{id:r.id,title:r.title,first_date:r.first_date,start_time:r.start_time?.slice(0,5)??null,recurrence:r.recurrence,dart_type:r.dart_type,entry_fee:r.entry_fee,source_url:source,details:r.details,venue:{id:l.id,name:l.name,address:[l.address1,l.address2,l.city,l.state,l.postal].filter(Boolean).join(', '),city:l.city}}]});
}
