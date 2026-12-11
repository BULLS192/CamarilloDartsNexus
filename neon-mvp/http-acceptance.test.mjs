import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {once} from 'node:events';import {generateKeyPair,SignJWT} from 'jose';import {createNexusServer} from './server.mjs';import {blankWorkspace} from './access.mjs';import {buildBracket,settle,ready} from './engine.mjs';
const org={id:'11111111-1111-4111-8111-111111111111',name:'Synthetic SCD'},foreign='22222222-2222-4222-8222-222222222222',issuer='https://isolated-auth.invalid';
const owner='33333333-3333-4333-8333-333333333333',viewer='44444444-4444-4444-8444-444444444444',director='55555555-5555-4555-8555-555555555555';
const copy=x=>structuredClone(x),reply=rows=>({rows,rowCount:rows.length});
function fixture(){const s=blankWorkspace(org.name);const entries=Array.from({length:4},(_,i)=>({id:'P'+i,name:'Practice '+i,members:['Practice '+i]}));const e={id:'event',name:'Practice tournament',org:org.name,mode:'Tournament',format:'double',rules:{game:'01',start:301,in:'open',out:'double',cricket:'standard',best:1},entries,matches:buildBracket(entries.map(x=>x.id),'double'),fee:0,added:0,deduction:0,paid:[]};settle(e);s.events=[e];s.selected=e.id;return s;}
function fakePool(){
 const store={state:fixture(),revision:1,operations:new Map(),audits:0,training:null,registry:[{ref:'nexus:NX-0000009',player_id:'NX-0000009',name:'Other organization player',source:'NEXUS'},{ref:'legacy:archive-1',player_id:'archive-1',name:'Archive player',source:'Camarillo archive'}],roles:new Map([[owner,['owner']],[viewer,['player']],[director,['tournament_director']]])};let tail=Promise.resolve();
 const query=async(sql,a=[])=>{
 if(sql.startsWith('UPDATE nexus_mvp.identity_claims'))return reply(store.roles.has(a[0])?[{person_id:a[0]}]:[]);
 if(sql.startsWith('SELECT id,nexus_id,display_name FROM nexus_import.nexus_people'))return reply([{id:a[0],nexus_id:a[0],display_name:'Practice member'}]);
 if(sql.startsWith('SELECT o.id,o.name,'))return reply(store.roles.has(a[0])?[{...org,roles:store.roles.get(a[0])}]:[]);
 if(sql.startsWith('SELECT CASE WHEN bool_or'))return reply([{roles:store.roles.get(a[1])??[]}]);
 if(sql.startsWith('SELECT ref,player_id,name,source FROM nexus_mvp.player_registry WHERE ref=ANY'))return reply(store.registry.filter(p=>a[0].includes(p.ref)));if(sql.startsWith('SELECT ref,player_id,name,source FROM nexus_mvp.player_registry'))return reply(store.registry.filter(p=>(p.name+' '+p.player_id).toLowerCase().includes(a[0].toLowerCase())&&(a[1]==='all'||p.source===a[1])).slice(a[2],a[2]+51));
 if(sql.startsWith('SELECT ref,player_id,name,source FROM nexus_mvp.create_directory_player')){if(store.registry.some(p=>p.name.toLowerCase()===a[0].toLowerCase()))throw Object.assign(Error('duplicate'),{code:'23505'});const p={ref:'nexus:NX-0000030',player_id:'NX-0000030',name:a[0],source:'NEXUS'};store.registry.push(p);return reply([p]);}
 if(sql.startsWith('SELECT DISTINCT p.nexus_id,p.display_name FROM nexus_import.nexus_people'))return reply([]);
 if(sql.startsWith('SELECT id,name,city,state,address_line1,address_line2,postal_code,country_code,website_url,status,latitude,longitude,research,platforms FROM nexus_mvp.venue_directory'))return reply([{id:'archive-venue',name:'Archive practice venue',city:'Spring',state:'TX',status:'active',research:{public_phone:'2815550100'},platforms:['bullshooter']}]);
 if(sql.startsWith('SELECT id,name,competition_type,competition_mode,dart_type'))return reply([]);
 if(sql.startsWith('SELECT pg_advisory_xact_lock'))return reply([]);
 if(sql.startsWith('SELECT revision::text,simulation,last_operation'))return reply(store.training?[copy(store.training)]:[]);
 if(sql.startsWith('INSERT INTO nexus_mvp.training_sessions')){store.training={revision:String(a[1]),simulation:JSON.parse(a[2]),last_operation:a[3],last_actor:a[4],last_request_hash:a[5]};return reply([]);}
 if(sql.startsWith('SELECT 1 FROM nexus_mvp.workspaces'))return reply([{'?column?':1}]);
 if(sql.startsWith('SELECT revision::text,locations FROM nexus_mvp.global_locations'))return reply([{revision:'1',locations:[]}]);
 if(sql.startsWith('SELECT e->>'))return reply([]);
 if(sql.startsWith('SELECT revision::text,state FROM nexus_mvp.workspaces'))return reply(a[0]===org.id?[{revision:String(store.revision),state:copy(store.state)}]:[]);
 if(sql.startsWith('SELECT actor_id,request_hash,result FROM nexus_mvp.match_operations'))return reply(store.operations.has(a[1])?[copy(store.operations.get(a[1]))]:[]);
 if(sql.startsWith('UPDATE nexus_mvp.workspaces SET state=')){store.state=JSON.parse(a[1]);store.revision++;return reply([{revision:String(store.revision)}]);}
 if(sql.startsWith('INSERT INTO nexus_mvp.workspace_audit')){store.audits++;return reply([]);}
 if(sql.startsWith('INSERT INTO nexus_mvp.match_operations')){assert.ok(!store.operations.has(a[1]));store.operations.set(a[1],{actor_id:a[2],request_hash:a[6],result:JSON.parse(a[8])});return reply([]);}
 if(sql.startsWith('SELECT o.name,w.state FROM nexus_mvp.workspaces'))return reply(a[0]===org.id?[{name:org.name,state:copy(store.state)}]:[]);
 throw Error('Unexpected isolated test query: '+sql);
 };
 return {store,query,async connect(){let unlock;return {async query(sql,a){if(sql==='BEGIN'){const before=tail;tail=new Promise(r=>unlock=r);await before;return reply([]);}if(sql==='COMMIT'||sql==='ROLLBACK'){unlock();return reply([]);}return query(sql,a);},release(){}};}};
}
async function setup(t){const {publicKey,privateKey}=await generateKeyPair('EdDSA');const pool=fakePool(),server=createNexusServer({pool,authBaseUrl:issuer+'/auth',jwks:publicKey});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));const base='http://127.0.0.1:'+server.address().port;
 const token=async(id,iss=issuer)=>new SignJWT({}).setProtectedHeader({alg:'EdDSA'}).setIssuer(iss).setSubject(id).setExpirationTime('5m').sign(privateKey);
 const call=async(path,method='GET',jwt=null,body,headers={})=>{const r=await fetch(base+path,{method,headers:{...(jwt?{Authorization:'Bearer '+jwt}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,headers:r.headers,body:(r.headers.get('content-type')||'').includes('application/json')?await r.json():await r.text()};};
 return {pool,call,token};}
test('A1/A5 actual HTTP routes reject anonymous, bad issuer and cross-org access; enforce mode and manager scope',async t=>{
 const {call,token}=await setup(t),a=await token(owner),v=await token(viewer),d=await token(director);
 const health=await call('/health');assert.equal(health.status,200);assert.equal(health.body.version,'1.0.0-rc.18');assert.equal(health.headers.get('x-content-type-options'),'nosniff');
 const page=await call('/');assert.equal(page.status,200);assert.match(page.body,/Release Candidate 18/);assert.equal(page.headers.get('x-frame-options'),'DENY');
 assert.equal((await call('/api/me')).status,401);assert.equal((await call('/api/me','GET','invalid')).status,401);assert.equal((await call('/api/me','GET',await token(owner,'https://wrong.invalid'))).status,401);
 assert.equal((await call('/api/me','GET',a)).body.orgs[0].access.owner,true);
 assert.equal((await call('/api/workspace/'+foreign,'GET',a)).status,403);
 assert.equal((await call('/api/my-player/'+foreign,'GET',v)).status,403);const mine=await call('/api/my-player/'+org.id,'GET',v);assert.equal(mine.status,200);assert.deepEqual(mine.body.events,[]);assert.equal(mine.body.state,undefined);assert.equal((await call('/api/backup/'+org.id,'GET',v)).status,403);assert.equal((await call('/api/admin/'+org.id,'GET',d)).status,403);
 assert.equal((await call('/api/workspace/'+org.id,'PUT',v,{})).status,403);
 const projected=(await call('/api/workspace/'+org.id,'GET',v)).body.state;assert.equal(projected.drafts,undefined);assert.equal(projected.events[0].paid,undefined);
 assert.equal((await call('/api/watch/'+org.id+'/event')).status,404);
 assert.equal((await call('/api/auth/sign-in/email','POST',null,{}, {Origin:'https://foreign.invalid'})).status,403);
});
test('A3 actual score HTTP handler: two concurrent simulated clients, idempotent retry, stale revision and revoked role',async t=>{
 const {call,token,pool}=await setup(t),a=await token(owner),d=await token(director),v=await token(viewer),e=pool.store.state.events[0],ms=e.matches.filter(m=>ready(e,m)),url='/api/score/'+org.id;
 const cmd=(m,action,expectedVersion,input)=>({operationId:randomUUID(),eventId:e.id,matchId:m.id,expectedVersion,action,...(input?{input}:{})});
 const starts=await Promise.all(ms.map((m,i)=>call(url,'POST',i?a:d,cmd(m,'start',0))));assert.ok(starts.every(x=>x.status===200));assert.notEqual(pool.store.state.events[0].matches[0].board,pool.store.state.events[0].matches[1].board);
 const visit=cmd(ms[0],'visit',1,{total:180,used:3}),before=pool.store.revision;
 const results=await Promise.all([call(url,'POST',a,visit),call(url,'POST',a,visit)]);assert.ok(results.every(x=>x.status===200));assert.equal(results.filter(x=>x.body.duplicate).length,1);assert.equal(pool.store.revision,before+1);assert.equal(pool.store.operations.size,3);
 assert.equal((await call(url,'POST',a,cmd(ms[0],'visit',1,{total:180,used:3}))).status,409);assert.equal((await call(url,'POST',d,visit)).status,409);
 assert.equal((await call(url,'POST',a,{...visit,input:{total:60,used:3}})).status,409);
 const other=await call(url,'POST',d,cmd(ms[1],'visit',1,{total:180,used:3}));assert.equal(other.status,200);
 assert.equal(pool.store.state.events[0].matches[0].game.leg.remaining[0],121);assert.equal(pool.store.state.events[0].matches[1].game.leg.remaining[0],121);
 assert.equal((await call(url,'POST',v,cmd(ms[0],'visit',2,{total:0,used:3}))).status,403);
 pool.store.roles.set(director,['player']);assert.equal((await call(url,'POST',d,cmd(ms[1],'visit',2,{total:0,used:3}))).status,403);assert.equal(pool.store.audits,4);
});
test('A2/A6 public privacy and verified backup HTTP paths',async t=>{
 const {call,token,pool}=await setup(t),a=await token(owner),v=await token(viewer);
 pool.store.state.events[0].published=true;
 const publicView=await call('/api/watch/'+org.id+'/event');assert.equal(publicView.status,200);assert.equal(publicView.body.event.paid,undefined);assert.equal(publicView.body.event.entries,undefined);
 const b=await call('/api/backup/'+org.id,'GET',a);assert.equal(b.status,200);assert.ok(b.body.sha256);assert.equal((await call('/api/backup-validate/'+org.id,'POST',a,b.body)).status,200);
 const corrupted=copy(b.body);corrupted.state.events[0].name='Altered';assert.equal((await call('/api/backup-validate/'+org.id,'POST',a,corrupted)).status,422);
 assert.equal((await call('/api/backup-validate/'+org.id,'POST',v,b.body)).status,403);assert.equal(pool.store.revision,1);assert.equal(pool.store.operations.size,0);
});

test('scorer HTTP scope denies director operations and allows only assigned match visits',async t=>{const {call,token,pool}=await setup(t);pool.store.roles.set(viewer,['scorer']);const a=await token(owner),v=await token(viewer),e=pool.store.state.events[0],m=e.matches.find(x=>ready(e,x)),url='/api/score/'+org.id,cmd=(action,expectedVersion,input)=>({operationId:randomUUID(),eventId:e.id,matchId:m.id,action,expectedVersion,input});assert.equal((await call(url,'POST',v,cmd('start',0))).status,403);assert.equal((await call(url,'POST',a,cmd('start',0))).status,200);assert.equal((await call(url,'POST',v,cmd('release',1))).status,403);const r=await call(url,'POST',v,cmd('visit',1,{total:60,used:3}));assert.equal(r.status,200);assert.equal(r.body.state.events[0].paid,undefined);assert.equal((await call('/api/workspace/'+org.id,'PUT',v,{})).status,403);assert.equal((await call('/api/backup/'+org.id,'GET',v)).status,403);pool.store.roles.set(viewer,['player']);assert.equal((await call(url,'POST',v,cmd('visit',2,{total:60,used:3}))).status,403);});

test('persistent shared practice HTTP: two clients, exact retry, stale conflict, resume and no live workspace changes',async t=>{const {call,token,pool}=await setup(t),a=await token(owner),v=await token(viewer),url='/api/training/'+org.id,before=copy(pool.store.state);assert.equal((await call(url,'GET',v)).status,403);assert.equal((await call('/api/training/'+foreign,'GET',a)).status,403);const create={operationId:randomUUID(),expectedRevision:0,action:'create',config:{count:8,game:'301',boards:4,best:1}};const r=await call(url,'POST',a,create);assert.equal(r.status,200);assert.equal(r.body.revision,1);assert.equal((await call(url,'POST',a,create)).body.duplicate,true);const commands=[1,1].map(ticks=>({operationId:randomUUID(),expectedRevision:1,action:'advance',ticks})),results=await Promise.all(commands.map(c=>call(url,'POST',a,c)));assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);const next=await call(url,'GET',a);assert.equal(next.body.revision,2);assert.ok(next.body.session.boards.length);const b=next.body.session.boards[0];const visit={operationId:randomUUID(),expectedRevision:2,action:'visit',matchId:b.id,matchVersion:b.version,input:{total:60,used:3}};const scored=await call(url,'POST',a,visit);assert.equal(scored.status,200);assert.equal(scored.body.revision,3);assert.equal((await call(url,'POST',a,visit)).body.duplicate,true);assert.deepEqual(pool.store.state,before);assert.equal(pool.store.operations.size,0);assert.equal(pool.store.audits,0);});

test('central directory is cross-organization for directors, excludes private fields, creation is manager-only',async t=>{const {call,token,pool}=await setup(t),a=await token(owner),v=await token(viewer),d=await token(director),url='/api/player-directory/'+org.id;assert.equal((await call(url,'GET',v)).status,403);assert.equal((await call('/api/player-directory/'+foreign,'GET',d)).status,403);const r=await call(url+'?q=other','GET',d);assert.equal(r.status,200);assert.deepEqual(r.body.players,[pool.store.registry[0]]);assert.equal(r.body.players[0].email,undefined);assert.equal((await call(url,'POST',d,{name:'New profile'})).status,403);assert.equal((await call(url,'POST',a,{name:'Other organization player'})).status,409);const created=await call(url,'POST',a,{name:'New profile'});assert.equal(created.status,200);assert.equal(created.body.player.name,'New profile');assert.equal((await call(url+'?q=new','GET',d)).body.players.length,1);assert.equal(pool.store.roles.size,3);});

test('directory source filter, paging and exact reference lookup remain director scoped',async t=>{const {call,token,pool}=await setup(t),a=await token(owner),v=await token(viewer),url='/api/player-directory/'+org.id;for(let i=0;i<55;i++)pool.store.registry.push({ref:'nexus:more'+i,player_id:'more'+i,name:'Extra '+i,source:'NEXUS'});const first=await call(url+'?source=NEXUS&page=0','GET',a);assert.equal(first.body.players.length,50);assert.equal(first.body.hasMore,true);const next=await call(url+'?source=NEXUS&page=1','GET',a);assert.equal(next.body.players.length,6);assert.equal(next.body.hasMore,false);assert.equal((await call(url+'?source=Camarillo%20archive','GET',a)).body.players.length,1);assert.equal((await call(url+'?page=-1','GET',a)).status,400);const exact=url+'?ref=legacy%3Aarchive-1';assert.equal((await call(exact,'GET',v)).status,403);assert.deepEqual((await call(exact,'GET',a)).body.players,[pool.store.registry[1]]);});

test('catalog queries restricted venue view and returns enriched records only to authorized directors',async t=>{const {call,token}=await setup(t),a=await token(owner),v=await token(viewer),d=await token(director),url='/api/catalog/'+org.id;assert.equal((await call(url,'GET',v)).status,403);assert.equal((await call('/api/catalog/'+foreign,'GET',d)).status,403);const r=await call(url,'GET',a);assert.equal(r.status,200);assert.equal(r.body.venues.length,1);assert.deepEqual(r.body.venues[0].platforms,['bullshooter']);assert.equal(r.body.venues[0].research.public_phone,'2815550100');assert.equal(r.body.venues[0].metadata,undefined);});
