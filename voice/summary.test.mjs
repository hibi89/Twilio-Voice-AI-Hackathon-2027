import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {openQueue} from './queue.mjs'
import {readSummary,reviewView} from './summary.mjs'
const dir=t=>{
 const path=mkdtempSync(join(tmpdir(),'review-summary-'))
 t.after(()=>rmSync(path,{recursive:true,force:true}))
 return join(path,'internal.sqlite')
}
const snapshot=(samePending=0,sameReviewed=0,newPending=0,newReviewed=0)=>({schema:'second-count.reviews.v1',samePending,sameReviewed,newPending,newReviewed})
const run=file=>spawnSync(process.execPath,[fileURLToPath(new URL('summary.mjs',import.meta.url))],{env:{...process.env,TRAINING_DB:file},encoding:'utf8',windowsHide:true,timeout:5000})
test('absent is not zero and no file is created',t=>{
 const path=dir(t)
 const r=run(path)
 assert.equal(r.status,1);assert.equal(r.stdout,'');assert.ok(!r.stderr.includes(path))
 assert.equal(existsSync(path),false)
 const q=openQueue(path);q.close()
 assert.deepEqual(readSummary(path),snapshot())
})
test('only totals leave the worklist, even when reading while the original program runs',t=>{
 const path=dir(t),q=openQueue(path)
 try{
  const a=randomUUID(),b=randomUUID()
  q.claimCall('a'.repeat(64),a);q.noteIntent(a,'SAME')
  q.claimCall('b'.repeat(64),b);q.noteIntent(b,'NEW')
  q.record(a,'SAME');q.record(a,'SAME');q.record(b,'NEW')
  assert.deepEqual(readSummary(path),snapshot(1,0,1,0))
  q.markReviewed(a);q.markReviewed(b)
 }finally{q.close()}
 const db=new DatabaseSync(path)
 db.exec("INSERT INTO retry_window VALUES ('expired-sensitive-marker',0)")
 db.close()
 const before=readFileSync(path)
 const result=run(path)
 assert.equal(result.status,0)
 assert.deepEqual(JSON.parse(result.stdout),snapshot(0,1,0,1))
 assert.deepEqual(readFileSync(path),before)
})
test('do not issue partial totals or trust a view instead of a table',t=>{
 const path=dir(t),db=new DatabaseSync(path)
 try{
  db.exec("CREATE VIEW tasks AS SELECT 'NEW' reason,1 reviewed")
  assert.throws(()=>readSummary(path))
  db.exec("DROP VIEW tasks;CREATE TABLE tasks(reason TEXT, reviewed INTEGER); INSERT INTO tasks VALUES ('NEW',0),('unknown',2)")
  assert.throws(()=>readSummary(path))
 }finally{db.close()}
})
test('one bound local source, no snapshot summing, no rollback, no raw fields',()=>{
 const key={},v=reviewView(key)
 const a=snapshot(2,0,1,0),b=snapshot(1,1,1,0)
 assert.equal(v.receive({},a),'NOT_BOUND')
 assert.equal(v.current(),null)
 assert.equal(v.receive(key,a),'UPDATED')
 assert.equal(v.receive(key,a),'UNCHANGED')
 assert.equal(v.receive(key,b),'UPDATED')
 for(const older of [a,snapshot(0,1,1,0),snapshot(10,1,0,0)])assert.equal(v.receive(key,older),'RECHECK_SOURCE')
 for(const bad of [null,{...b,raw:'omit'},{...b,schema:'other'},...[-1,NaN,Infinity,2.5,'4',null,Number.MAX_SAFE_INTEGER].map(n=>snapshot(n))])
  assert.equal(v.receive(key,bad),'INVALID')
 v.current().samePending=5
 assert.deepEqual(v.current(),b)
})
