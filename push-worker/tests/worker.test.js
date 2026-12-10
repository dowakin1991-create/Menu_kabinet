import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {createHandler} from '../src/index.js';
import {ApiError} from '../src/firebase.js';
import {validateSubscription} from '../src/policy.js';
const sqlite=new DatabaseSync(':memory:');
const db={
 exec:async sql=>sqlite.exec(sql),
 prepare(sql){const stmt=sqlite.prepare(sql);let params=[];return {
 bind(...values){params=values;return this},
 first:async()=>stmt.get(...params)||null,
 all:async()=>({results:stmt.all(...params)}),
 run:async()=>stmt.run(...params)
 }},
 async batch(statements){sqlite.exec('BEGIN');try{for(const stmt of statements)await stmt.run();sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}}
};
await db.exec(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));
after(()=>sqlite.close());
const origin='https://dowakin1991-create.github.io';
const env={DB:db,ALLOWED_ORIGIN:origin,FIREBASE_SERVICE_ACCOUNT:'mock',VAPID_JSON:JSON.stringify({publicKey:'public',privateKey:'secret'})};
let revoked=false,sendCount=0,providerStatus=201,encryptionFails=false,lastPayloadData=null;
const documents=new Map([['schedules/2026-10',{employees:[]}]]);
const handler=createHandler({
 authenticate:async(req,env,admin)=>{const uid=req.headers.get('Authorization');if(!uid)throw new ApiError('unauthenticated','Login',401);if(uid==='outsider'||(admin&&uid!=='owner'))throw new ApiError('permission-denied','Denied',403);return uid;},
 access:async(_,uid)=>uid==='owner'||(uid==='worker'&&!revoked),document:async(_,path)=>documents.get(path)||null,
 buildPushPayload:async(payload)=>{lastPayloadData=payload.data;if(encryptionFails)throw new TypeError('sensitive data');return {method:'POST',body:'encrypted'}},send:async()=>{sendCount++;return new Response(providerStatus===403?JSON.stringify({reason:'BadJwtToken',private:'sensitive data'}):null,{status:providerStatus})}
});
const call=async(route,uid,data={},customOrigin=origin)=>{
 const response=await handler(new Request('https://push.example/'+route,{method:'POST',headers:{Origin:customOrigin,...(uid?{Authorization:uid}:{}),'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 return {status:response.status,body:response.status===403&&customOrigin!==origin?null:await response.json()};
};
const sub=name=>({endpoint:'https://web.push.apple.com/'+name,keys:{p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]).toString('base64url'),auth:Buffer.alloc(16,1).toString('base64url')}});
test('CORS, authentication and admin gate fail closed',async()=>{
 assert.equal((await call('pushConfig',null)).status,401);
 assert.equal((await call('pushConfig','outsider')).status,403);
 assert.equal((await call('pushSchedule','worker',{month:'2026-10'})).status,403);
 assert.equal((await call('pushConfig','owner',{},'https://evil.example')).status,403);
 assert.deepEqual((await call('pushConfig','owner')).body,{publicKey:'public'});
});
test('subscription validation prevents arbitrary outgoing URLs',()=>{
 assert.deepEqual(validateSubscription(sub('test')),sub('test'));
 for(const endpoint of ['https://localhost/x','https://web.push.apple.com.evil.example/x','https://169.254.169.254/x','http://web.push.apple.com/x','https://u:p@web.push.apple.com/x'])assert.throws(()=>validateSubscription({...sub('test'),endpoint}));
});
test('subscription limit is enforced in database, rebinding and owner-only deletion work',async()=>{
 for(let i=0;i<10;i++)assert.equal((await call('pushSubscribe','worker',{subscription:sub('device'+i)})).status,200);
 assert.equal((await call('pushSubscribe','worker',{subscription:sub('extra')})).status,429);
 assert.equal((await call('pushSubscribe','worker',{subscription:sub('device1')})).status,200);
 await call('pushUnsubscribe','owner',{endpoint:sub('device1').endpoint});
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM devices').first()).n,10);
 await call('pushSubscribe','owner',{subscription:sub('device1')});
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM devices').first()).n,10);
 await call('pushUnsubscribe','owner',{endpoint:sub('device1').endpoint});
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM devices').first()).n,9);
});
test('jobs are owner-scoped, deduplicate sends and recheck revoked recipients',async()=>{
 const first=await call('pushSchedule','owner',{month:'2026-10',notices:[{kind:'schedule',day:15,endDay:17}]});assert.equal(first.status,200);assert.equal(first.body.total,9);
 const stored=await db.prepare('SELECT month,notices FROM job_payload WHERE job=?').bind(first.body.jobId).first();assert.equal(stored.month,'2026-10');assert.equal(stored.notices,'[{"kind":"schedule","day":15,"endDay":17}]');
 const {jobId}=first.body;
 assert.equal((await call('pushSchedule','owner',{month:'2026-10',notices:[{kind:'schedule',day:15}]})).status,429);
 const one=await call('pushDeliver','owner',{jobId,index:0});assert.equal(one.body.accepted,1);
 const again=await call('pushDeliver','owner',{jobId,index:0});assert.equal(again.body.skipped,1);assert.equal(sendCount,1);
 revoked=true;
 const two=await call('pushDeliver','owner',{jobId,index:1});assert.equal(two.body.removed,1);assert.equal(sendCount,1);
 assert.equal((await call('pushDeliver','owner',{jobId:'wrong',index:0})).status,403);
});

test('delivery diagnostics expose only safe codes, including encryption and provider rejection',async()=>{
 revoked=false;
 const job=await db.prepare('SELECT id FROM jobs LIMIT 1').first();
 providerStatus=403;
 const rejected=await call('pushDeliver','owner',{jobId:job.id,index:2});
 assert.equal(rejected.body.failed,1);
 assert.equal(rejected.body.diagnostic,'provider-http-403-BadJwtToken');
 assert.ok(!JSON.stringify(rejected.body).includes('sensitive'));
 encryptionFails=true;
 const failed=await call('pushDeliver','owner',{jobId:job.id,index:3});
 assert.equal(failed.body.diagnostic,'encryption-TypeError');
 assert.ok(!JSON.stringify(failed.body).includes('sensitive'));
});

test('targeted schedule jobs include only devices belonging to affected roster employees',async()=>{
 revoked=false;providerStatus=201;
 documents.set('schedules/2026-10',{employees:[{id:'worker-a',shifts:[15],shiftsFirst:[],shiftsSecond:[]},{id:'worker-b',shifts:[],shiftsFirst:[16],shiftsSecond:[]}]});
 documents.set('employeeAccess/worker-a',{uid:'worker'});
 documents.set('employeeAccess/worker-b',{uid:'owner'});
 await db.prepare("UPDATE rate SET at=0 WHERE id='team-owner'").run();
 const expected=await db.prepare("SELECT COUNT(*) AS n FROM devices WHERE uid='worker'").first();
 const job=await call('pushSchedule','owner',{month:'2026-10',notices:[{kind:'schedule',day:15}],targetEmployeeIds:['worker-a']});
 assert.equal(job.status,200);assert.equal(job.body.targeted,true);assert.equal(job.body.total,expected.n);
 const rows=await db.prepare('SELECT DISTINCT devices.uid FROM deliveries JOIN devices ON devices.id=deliveries.device WHERE deliveries.job=?').bind(job.body.jobId).all();
 assert.deepEqual(rows.results.map(row=>row.uid),['worker']);
 await db.prepare("UPDATE rate SET at=0 WHERE id='team-owner'").run();
 const invalid=await call('pushSchedule','owner',{month:'2026-10',notices:[{kind:'schedule',day:15}],targetEmployeeIds:['not-on-roster']});
 assert.equal(invalid.status,400);
});

test('per-day targeted notices are filtered to each employee before push encryption',async()=>{
 revoked=false;providerStatus=201;encryptionFails=false;lastPayloadData=null;
 documents.set('schedules/2026-10',{employees:[{id:'worker-a',shifts:[15],shiftsFirst:[],shiftsSecond:[]},{id:'worker-b',shifts:[],shiftsFirst:[16],shiftsSecond:[]}]});
 documents.set('employeeAccess/worker-a',{uid:'worker'});
 documents.set('employeeAccess/worker-b',{uid:'owner'});
 await db.prepare("UPDATE rate SET at=0 WHERE id='rate-unused'").run();
 await db.prepare("UPDATE rate SET at=0 WHERE id='team-owner'").run();
 const job=await call('pushSchedule','owner',{month:'2026-10',notices:[
  {kind:'schedule',day:15,targetEmployeeIds:['worker-a']},
  {kind:'schedule',day:16,targetEmployeeIds:['worker-b']}
 ]});
 assert.equal(job.status,200);
 const delivery=await call('pushDeliver','owner',{jobId:job.body.jobId,index:0});
 assert.equal(delivery.body.accepted,1);
 const payload=JSON.parse(lastPayloadData);
 assert.deepEqual(payload.notices,[{kind:'schedule',day:15}]);
 assert.ok(!lastPayloadData.includes('worker-a'));
 assert.ok(!lastPayloadData.includes('_targetUids'));
});
