import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {openQueue} from './queue.mjs'
import {inspect} from './coverage.mjs'
import {readSummary} from './summary.mjs'
const local=fileURLToPath(new URL('.',import.meta.url))
function path(t){
 const dir=mkdtempSync(join(tmpdir(),'journal-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return join(dir,'training.sqlite')
}
const run=(file,...args)=>spawnSync(process.execPath,args,{cwd:local,env:{...process.env,TRAINING_DB:file},encoding:'utf8',timeout:7000,windowsHide:true})
const tag='a'.repeat(64)
for(const step of ['open','intent','saved','conflict']){
 test('immediate child exit after '+step,t=>{
  const f=path(t),id=randomUUID()
  const r=run(f,'--input-type=module','-e',`
   import {openQueue} from './queue.mjs'
   const db=openQueue()
   db.claimCall('${tag}','${id}')
   if('${step}'!=='open')db.noteIntent('${id}','NEW')
   if('${step}'==='saved')db.record('${id}','NEW')
   if('${step}'==='conflict')db.record('${id}','SAME')
   process.exit(17)`)
  assert.equal(r.status,17)
  const before=readFileSync(f)
  const {exceptions,tasks}=inspect(f)
  assert.deepEqual(exceptions.map(x=>x.state),step==='saved'?[]:[{open:'OPEN_OR_INTERRUPTED',intent:'MISSING_TASK',conflict:'CONFLICT'}[step]])
  assert.equal(tasks.length,Number(['saved','conflict'].includes(step)))
  const list=run(f,'queue.mjs','list')
  assert.equal(list.status,step==='saved'?0:2)
  if(step==='saved')assert.equal(readSummary(f).newPending,1)
  else{
   assert.ok(list.stdout.includes(exceptions[0].state))
   assert.throws(()=>readSummary(f))
   const s=run(f,'summary.mjs')
   assert.equal(s.status,1)
   assert.equal(s.stdout,'')
   assert.ok(!s.stderr.includes(id))
  }
  assert.deepEqual(readFileSync(f),before)
  const db=openQueue(f)
  try{
   assert.equal(db.markReviewed(id),step==='saved')
   assert.equal(db.claimCall(tag,randomUUID()),false)
  }finally{db.close()}
 })
}
test('closed proposal without intent clears only that reservation',t=>{
 const f=path(t),db=openQueue(f),a=randomUUID(),b=randomUUID()
 try{
  db.claimCall(tag,a)
  db.claimCall('b'.repeat(64),b)
  db.noteIntent(a,'NEW')
  db.discardOpen(a);db.discardOpen(b)
  assert.deepEqual(inspect(f).exceptions.map(x=>x.id),[a])
  assert.throws(()=>db.noteIntent(a,'SAME'))
  assert.throws(()=>db.noteIntent(b,'SAME'))
  db.record(a,'NEW')
  assert.equal(readSummary(f).newPending,1)
 }finally{db.close()}
})
test('failed reservation rolls back setup marker',t=>{
 const f=path(t),db=openQueue(f),a=randomUUID(),next='b'.repeat(64)
 try{
  db.claimCall(tag,a)
  assert.throws(()=>db.claimCall(next,a))
  assert.equal(db.seenCall(next),false)
  assert.equal(db.claimCall(next,randomUUID()),true)
  assert.equal(inspect(f).exceptions.length,2)
 }finally{db.close()}
})
test('missing file or journal never appears as zero',t=>{
 const f=path(t)
 for(const args of [['coverage.mjs'],['queue.mjs','list'],['summary.mjs']]){
  assert.equal(run(f,...args).status,1)
  assert.ok(!existsSync(f))
 }
 const db=openQueue(f)
 db.close()
 const damaged=new DatabaseSync(f)
 damaged.exec('DROP TABLE sessions')
 damaged.close()
 assert.throws(()=>inspect(f))
 assert.throws(()=>readSummary(f))
 assert.equal(run(f,'queue.mjs','list').status,1)
 assert.throws(()=>inspect(f))
})
