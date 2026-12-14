import test from 'node:test';import assert from 'node:assert/strict';import {validateListing,publicListings} from './public-events.mjs';
const venues=[{id:'a',name:'Test venue',active:true,city:'Houston',email:'private@example.invalid',notes:'private'}];
const input={locationId:'a',title:'Blind draw',date:'2026-12-15',time:'19:30',recurrence:'weekly',dartType:'steel',fee:'10',source:'https://example.com/event',details:''};
test('listing validation and safe public projection',()=>{assert.equal(validateListing(input,venues).fee,10);for(const patch of [{date:'2026-02-30'},{time:'25:00'},{source:'javascript:alert(1)'},{locationId:'missing'},{fee:'-1'}])assert.throws(()=>validateListing({...input,...patch},venues));const rows=publicListings([{id:'x',location_id:'a',title:'Test',source_url:input.source,first_date:input.date,start_time:'19:30:00',recurrence:'weekly',dart_type:'steel',details:''}],venues);assert.equal(rows[0].venue.email,undefined);assert.equal(rows[0].venue.notes,undefined);assert.equal(rows[0].start_time,'19:30');assert.equal(publicListings([{location_id:'a',source_url:'javascript:alert(1)'}],venues)[0].source_url,null);});

import {occurs} from './public/events-schedule.js';
test('manual listing does not require Facebook link; distinguishes zero from unknown; validates prize terms',()=>{
 const x=validateListing({...input,source:'',signupTime:'19:00',barMatch:'0.5',barAdd:'0',moneyAdded:'',honeyPot:'50',honeyWomen:'4',bounty:'25',drawType:'Blind draw',organizer:'Host',skipDates:'2026-12-22',endDate:'2027-01-15'},venues);
 assert.equal(x.source,null);assert.equal(x.options.barMatch,0.5);assert.equal(x.options.barAdd,0);assert.equal(x.options.moneyAdded,null);assert.equal(x.options.honeyWomen,4);assert.equal(x.options.signupTime,'19:00');assert.deepEqual(x.options.skipDates,['2026-12-22']);
 for(const patch of [{barMatch:'-1'},{honeyWomen:'2.5'},{signupTime:'24:00'},{endDate:'2026-12-01'},{drawType:'Other'},{skipDates:'2026-02-30'}])assert.throws(()=>validateListing({...input,...patch},venues));
 const [row]=publicListings([{location_id:'a',source_url:null,first_date:input.date,start_time:'19:30:00',event_options:{...x.options,secret:'private'}}],venues);assert.equal(row.source_url,null);assert.equal(row.options.secret,undefined);assert.equal(row.options.barMatch,0.5);
});
test('weekly, alternating weekly, monthly and one-off calendar dates, cancellation and end date',()=>{
 const d=s=>new Date(s+'T00:00:00Z'),e={first_date:'2026-12-15',recurrence:'weekly',options:{skipDates:['2026-12-22'],endDate:'2026-12-31'}};
 assert.equal(occurs(e,d('2026-12-15')),true);assert.equal(occurs(e,d('2026-12-22')),false);assert.equal(occurs(e,d('2026-12-29')),true);assert.equal(occurs(e,d('2027-01-05')),false);assert.equal(occurs({...e,options:{repeatEvery:2}},d('2026-12-22')),false);
 assert.equal(occurs({...e,recurrence:'monthly',options:{}},d('2027-01-19')),true);assert.equal(occurs({...e,recurrence:'once',options:{}},d('2026-12-22')),false);
});

import {matchesEvent,sortEvents,eventMapGroups} from './public/events-filters.js';
test('event filters combine, preserve zero vs unknown, and map only recorded coordinates',()=>{
 const date=new Date('2026-12-14T00:00:00Z'),e={title:'Blind Draw',dart_type:'soft',recurrence:'weekly',entry_fee:'0',start_time:'19:00',venue:{id:'a',name:'Venue A',city:'Houston',latitude:29.76,longitude:-95.36},options:{barMatch:0.5,drawType:'Blind draw'}},b={...e,entry_fee:null,venue:{id:'b',name:'Venue B',city:'Spring',latitude:null,longitude:null}};
 assert.ok(matchesEvent(e,date,{type:'soft',city:'Houston',weekday:'1',fee:'free',prize:'match',draw:'Blind draw'}));assert.equal(matchesEvent(b,date,{fee:'10'}),false);assert.equal(matchesEvent(e,date,{weekday:'2'}),false);assert.equal(sortEvents([b,e],'fee-desc')[1],b);
 const m=eventMapGroups([{event:e,date},{event:e,date},{event:b,date}]);assert.equal(m.groups.length,1);assert.equal(m.groups[0].occurrences.length,2);assert.equal(m.unmapped.length,1);assert.equal(m.groups[0].point[0],29.76);
 const [row]=publicListings([{location_id:'a',source_url:null}], [{...venues[0],latitude:29.76,longitude:-95.36}]);assert.equal(row.venue.latitude,29.76);assert.equal(row.venue.email,undefined);
});
