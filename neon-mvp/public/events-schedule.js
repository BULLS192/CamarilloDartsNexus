const day=s=>new Date(s+'T00:00:00Z');
export function occurs(e,d){
 const start=day(e.first_date),delta=Math.round((d-start)/86400000),o=e.options??{},date=d.toISOString().slice(0,10);
 if(delta<0||o.endDate&&date>o.endDate||(o.skipDates??[]).includes(date))return false;
 if(e.recurrence==='weekly')return delta%(7*(o.repeatEvery===2?2:1))===0;
 if(e.recurrence==='monthly')return start.getUTCDay()===d.getUTCDay()&&Math.ceil(start.getUTCDate()/7)===Math.ceil(d.getUTCDate()/7);
 return delta===0;
}
