import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {JSDOM} from 'jsdom';import {blankWorkspace,accessPolicy} from './access.mjs';import {applyMatchCommand} from './match-commands.mjs';import {validateWorkspace} from './validation.mjs';import {ownPlayerView} from './player-portal.mjs';
const org={id:'11111111-1111-4111-8111-111111111111',name:'Space City Darts',roles:['owner'],access:accessPolicy(['owner'])},person={id:'22222222-2222-4222-8222-222222222222',nexus_id:'NX-0000001',display_name:'Fictional Founder'};
async function harness(t){
 let state=blankWorkspace(org.name),revision=0,writes=0;const errors=[];
 const dom=new JSDOM(readFileSync(new URL('./public/index.html',import.meta.url),'utf8'),{url:'https://nexus.omnidite.com/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window,d=w.document; t.after(()=>w.close());
 w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Request=Request;w.Response=Response;w.Headers=Headers;w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.addEventListener('error',e=>errors.push(e.message));w.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const response=(x,status=200)=>({ok:status===200,status,json:async()=>JSON.parse(JSON.stringify(x))});
 w.fetch=async(url,options={})=>{const path=new URL(url,'https://nexus.omnidite.com').pathname,method=options.method??'GET',data=options.body?JSON.parse(options.body):null;const snapshot=()=>({revision,locationRevision:1,reservedBoards:[],state});
 if(path==='/api/config')return response({firstPartyAuth:true,authUrl:'https://fake.invalid'});
 if(path==='/api/auth/get-session')return response({user:{id:person.id}});
 if(path==='/api/auth/token')return response({token:'isolated-test'});
 if(path==='/api/me')return response({person,orgs:[org]});
 if(path==='/api/my-player/'+org.id)return response({name:person.display_name,nexusId:person.nexus_id,...ownPlayerView(state,person.nexus_id)});
 if(path==='/api/workspace/'+org.id){if(method==='PUT'){assert.equal(data.revision,revision);assert.ok(validateWorkspace(data.state,org.name));state=structuredClone(data.state);revision++;writes++;}return response(snapshot());}
 if(path==='/api/score/'+org.id){const r=applyMatchCommand(state,data);assert.ok(validateWorkspace(state,org.name));revision++;writes++;return response({...snapshot(),...r});}
 throw Error('Unexpected isolated request '+path);};
 const bundle=readFileSync(new URL('./public/app.js',import.meta.url),'utf8').replaceAll('import.meta.url','"https://nexus.omnidite.com/app.js"');w.eval(bundle);
 const wait=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('UI did not reach expected state: '+d.querySelector('#authMessage')?.textContent+' / '+d.querySelector('#notice')?.textContent);};
 const $=s=>d.querySelector(s),click=s=>{const x=$(s);assert.ok(x,'Missing '+s);x.click();},change=(s,v)=>{const x=$(s);assert.ok(x,'Missing '+s);x.value=v;x.dispatchEvent(new w.Event('change',{bubbles:true}));};
 await wait(()=>!$('#workspace').hidden&&$('#app').textContent.includes('Organization workspace'));return {w,d,$,click,change,wait,errors,get state(){return state},get writes(){return writes},remoteVisit(){const e=state.events[0],m=e.matches.find(m=>m.game&&!m.result);applyMatchCommand(state,{eventId:e.id,matchId:m.id,action:'visit',expectedVersion:m.commandVersion,input:{total:45,used:3}});revision++;}};
}
test('UX12 actual bundled application DOM: dashboard, guided creation, registration, scoring, calendar and profile',async t=>{
 const a=await harness(t),{$,click,change,wait,w}=a;assert.match($('#identity-label').textContent,/NX-0000001/);assert.ok($('[data-act="ux-new"][data-id="Tournament"]'));
 click('[data-act="ux-new"][data-id="Tournament"]');assert.match($('#wizard-status').textContent,/Step 1/);assert.equal([...a.d.querySelectorAll('.ux-step')].filter(x=>!x.hidden).length,1);
 change('#create [name="name"]','Isolated UX tournament');click('#wizard-next');assert.match($('#wizard-status').textContent,/Step 2/);change('#create [name="kind"]','oneoff');change('#create [name="draw"]','singles');change('#create [name="format"]','single');assert.equal($('#create [name="fee"]').value,'0');
 click('#wizard-next');assert.match($('#wizard-status').textContent,/Step 3/);change('#create [name="set0_start"]','301');change('#create [name="set0_best"]','1');
 click('#wizard-next');assert.match($('#wizard-status').textContent,/Step 4/);change('#create [name="names"]','Practice A\nPractice B\nPractice C\nPractice D');click('#wizard-save');await wait(()=>a.state.drafts.length===1);assert.equal(a.state.drafts[0].name,'Isolated UX tournament');
 click('[data-act="reg-all"]');await wait(()=>a.state.drafts[0].registrations.every(r=>r.checked));click('[data-act="launch"]');await wait(()=>a.state.events.length===1);assert.ok($('[data-act="score"]'));
 click('[data-act="score"]');await wait(()=>!!$('#visit'));click('[data-act="ux-score-quick"][data-id="60"]');assert.equal($('#visit').value,'60');$('#visit').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await wait(()=>a.state.events[0].matches.some(m=>m.game?.history.length===1));await wait(()=>$('#visit')?.value==='');
 a.remoteVisit();click('[data-act="refresh"]');await wait(()=>$('#app').textContent.includes('Recent visits (2)'));assert.equal(a.state.events[0].matches.find(m=>m.game).game.history.length,2);click('[data-act="ux-score-quick"][data-id="60"]');a.remoteVisit();click('[data-act="refresh"]');await wait(()=>$('#app').textContent.includes('Recent visits (3)'));assert.equal($('#visit').value,'');click('[data-act="ux-focus"]');assert.ok(a.d.body.classList.contains('score-focus'));click('[data-act="back"]');assert.ok(!a.d.body.classList.contains('score-focus'));
 click('[data-act="bracket-mode"][data-id="map"]');assert.ok($('.bracket-canvas'));click('[data-act="ux-zoom"][data-id="0.75"]');assert.match($('.bracket-canvas').getAttribute('style'),/zoom:0.75/);$('.bracket-scroll').scrollLeft=120;click('[data-act="ux-bracket-full"]');assert.ok(a.d.body.classList.contains('bracket-expanded'));assert.equal($('.bracket-scroll').scrollLeft,120);click('[data-act="ux-bracket-full"]');assert.ok(!a.d.body.classList.contains('bracket-expanded'));click('[data-act="tab"][data-id="boards"]');assert.ok($('#ux-board-status'));change('#ux-board-status','occupied');assert.ok($('#app').textContent.includes('assigned')||$('#app').textContent.includes('Open score'));
 click('[data-act="tab"][data-id="calendar"]');change('#ux-cal-layout','week');assert.ok($('.ux-day-agenda'));change('#ux-cal-layout','month');assert.ok($('.ux-calendar'));
 click('[data-act="tab"][data-id="my-player"]');await wait(()=>$('#app').textContent.includes('Fictional Founder'));assert.match($('#app').textContent,/NX-0000001/);
 assert.equal(a.errors.length,0,a.errors.join('; '));assert.ok(a.writes>=4);
});
