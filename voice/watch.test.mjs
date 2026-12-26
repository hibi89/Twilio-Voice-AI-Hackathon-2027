import test from 'node:test'
import assert from 'node:assert/strict'
import {openQueue} from './queue.mjs'
import {readSummary} from './summary.mjs'
import {capture,render} from './signal.mjs'
import {mkdtempSync,rmSync,readFileSync,readdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
const setup=t=>{
 const dir=mkdtempSync(join(tmpdir(),'counter-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'training.sqlite')
 const emit=()=>spawnSync(process.execPath,[fileURLToPath(new URL('signal.mjs',import.meta.url))],{encoding:'utf8',cwd:dir,windowsHide:true,timeout:6000,env:{...process.env,TRAINING_DB:file}})
 return {file,dir,emit}
}
const counts=(pending=0,reviewed=0,missing=0,conflict=0,open=0,unbound=0)=>({pending,reviewed,missing,conflict,open,unbound})
test('separate matched work, conflicts, missing, open and unattached rows',t=>{
 const {file,dir,emit}=setup(t)
 const q=openQueue(file)
 try{
  const ids=Array.from({length:6},()=>randomUUID())
  for(const [n,id] of ids.entries()){
   if(n!==5)q.claimCall(String(n).repeat(64),id)
   if(n<4)q.noteIntent(id,'NEW')
   if(n===0||n===1||n===5)q.record(id,'NEW')
   if(n===3)q.record(id,'SAME')
  }
  q.markReviewed(ids[1])
  assert.throws(()=>readSummary(file))
  const before=readFileSync(file)
  assert.deepEqual(capture(file),counts(1,1,1,1,1,1))
  const result=emit()
  assert.equal(result.status,2)
  const html=readFileSync(join(dir,result.stdout.trim()),'utf8')
  for(const value of [...ids,file,dir,'reviewed":2'])assert.ok(!html.includes(value))
  assert.deepEqual(readFileSync(file),before)
  q.record(ids[2],'NEW')
  q.discardOpen(ids[4])
  assert.deepEqual(capture(file),counts(2,1,0,1,0,1))
  assert.throws(()=>readSummary(file))
 }finally{q.close()}
})
test('no worklist means no previous values or demo data and no created database',t=>{
 const {file,dir,emit}=setup(t)
 assert.equal(emit().status,1)
 assert.equal(existsSync(file),false)
 const html=readFileSync(join(dir,readdirSync(dir)[0]),'utf8')
 assert.match(html,/"data":null/)
 assert.doesNotMatch(html,/"pending":|"demo":/)
})
test('fresh empty snapshot is an explicit zero',t=>{
 const {file,emit}=setup(t)
 openQueue(file).close()
 assert.deepEqual(capture(file),counts())
 assert.equal(emit().status,0)
})
test('loss of a recorded intent is never counted as verified',t=>{
 const {file}=setup(t)
 const q=openQueue(file),id=randomUUID()
 try{
  q.claimCall('a'.repeat(64),id)
  q.record(id,'SAME')
  assert.deepEqual(capture(file),counts(0,0,0,1))
  assert.equal(q.markReviewed(id),false)
 }finally{q.close()}
})
