export const drawName=e=>e.options?.drawType==='Other'?e.options.drawOther||'Other':e.options?.drawType||'';
export const formatName=e=>e.options?.format==='Other'?e.options.formatOther||'Other':e.options?.format||'';
const positive=n=>n!=null&&Number(n)>0;
export function matchesEvent(e,date,f={}){
 const o=e.options??{},q=String(f.query??'').trim().toLowerCase(),fee=e.entry_fee==null||e.entry_fee===''?null:Number(e.entry_fee),extra=String(o.extras??'').toLowerCase();
 if(f.type&&f.type!=='all'&&f.type!==e.dart_type||f.city&&f.city!==e.venue.city||f.venue&&f.venue!==e.venue.id||f.weekday!=null&&f.weekday!==''&&Number(f.weekday)!==date.getUTCDay()||f.recurrence&&f.recurrence!==e.recurrence||f.draw&&f.draw!==drawName(e)||f.format&&f.format!==formatName(e)||f.organizer&&f.organizer!==o.organizer)return false;
 if(q&&![e.title,e.venue.name,e.venue.city,e.venue.address,o.organizer,drawName(e),formatName(e),o.extras].filter(Boolean).join(' ').toLowerCase().includes(q))return false;
 if(f.fee==='unknown'&&fee!==null||f.fee==='free'&&fee!==0||['10','15','20'].includes(f.fee)&&(fee===null||fee>Number(f.fee)))return false;
 if(f.prize==='match'&&!(positive(o.barMatch)||/bar match|bar matches|bar matching/.test(extra))||f.prize==='added'&&!(positive(o.barAdd)||positive(o.moneyAdded)||/\badded\b|\bbar adds\b/.test(extra))||f.prize==='honey'&&!(positive(o.honeyPot)||positive(o.honeyWomen)||/honey pot/.test(extra))||f.prize==='bounty'&&!(positive(o.bounty)||/bounty/.test(extra)))return false;
 return true;
}
export function sortEvents(events,sort='time'){
 const time=(a,b)=>(a.start_time||'99').localeCompare(b.start_time||'99')||a.venue.name.localeCompare(b.venue.name);
 const price=e=>e.entry_fee==null||e.entry_fee===''?null:Number(e.entry_fee);
 return [...events].sort((a,b)=>{if(sort==='venue')return a.venue.name.localeCompare(b.venue.name)||time(a,b);if(sort==='title')return a.title.localeCompare(b.title)||time(a,b);if(sort==='fee-asc'||sort==='fee-desc'){const x=price(a),y=price(b);if(x===null||y===null)return x===null&&y===null?time(a,b):x===null?1:-1;return (sort==='fee-asc'?x-y:y-x)||time(a,b);}return time(a,b);});
}
export function eventMapGroups(occurrences){
 const byVenue=new Map();for(const x of occurrences){const v=x.event.venue;if(!byVenue.has(v.id))byVenue.set(v.id,{venue:v,occurrences:[]});byVenue.get(v.id).occurrences.push(x);}
 const groups=[],unmapped=[];for(const {venue:v,occurrences:items} of byVenue.values()){if(typeof v.latitude!=='number'||typeof v.longitude!=='number'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)||Math.abs(v.latitude)>90||Math.abs(v.longitude)>180){unmapped.push(v);continue;}const types=new Set(items.map(x=>x.event.dart_type)),color=types.size>1?'#7759b4':types.has('soft')?'#16835d':types.has('steel')?'#2769ba':'#64748b';groups.push({point:[v.latitude,v.longitude],exact:true,label:v.name,venues:[v],occurrences:items,color});}
 return {groups,unmapped};
}
