import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {openQueue} from './queue.mjs'
import {readSummary} from './summary.mjs'
import {inspect} from './coverage.mjs'
import {capture} from './signal.mjs'
import {recordReview} from './review.mjs'
for(const type of ['unpaired','session loss','session loss after review'])test('quarantine '+type,t=>{
 const root=mkdtempSync(join(tmpdir(),'review-bind-')),file=join(root,'f.sqlite')
 const id=randomUUID(),q=openQueue(file)
 t.after(()=>{q.close();rmSync(root,{recursive:true,force:true})})
 if(type!=='unpaired'){
  q.claimCall('1'.repeat(64),id)
  q.noteIntent(id,'NEW')
 }
 q.record(id,'NEW')
 if(type.endsWith('after review'))assert.equal(q.markReviewed(id),true)
 const db=new DatabaseSync(file)
 try{db.exec('DELETE FROM sessions')}finally{db.close()}
 const before=readFileSync(file)
 assert.deepEqual(inspect(file).exceptions,[{id,state:'UNBOUND_TASK',expected:null,recorded:'NEW'}])
 assert.equal(q.receipt(id,'NEW'),'CONFLICT')
 assert.throws(()=>readSummary(file))
 assert.equal(q.markReviewed(id),false)
 assert.deepEqual(capture(file),{pending:0,reviewed:0,missing:0,conflict:0,open:0,unbound:1})
 assert.throws(()=>q.claimCall('2'.repeat(64),id))
 assert.equal(q.seenCall('2'.repeat(64)),false)
 const run=(module,...args)=>spawnSync(process.execPath,[fileURLToPath(new URL(module,import.meta.url)),...args],{encoding:'utf8',cwd:root,windowsHide:true,timeout:6000,env:{...process.env,TRAINING_DB:file}})
 assert.equal(run('coverage.mjs').status,2)
 assert.equal(run('queue.mjs','list').status,2)
 assert.notEqual(run('queue.mjs','review',id).status,0)
 assert.equal(run('summary.mjs').stdout,'')
 assert.equal(run('signal.mjs').status,2)
 assert.deepEqual(before,readFileSync(file))
})
test('false acknowledgement cannot announce success',()=>{
 for(const receipt of ['ABSENT','CONFLICT',undefined]){
  let writes=0
  assert.throws(()=>recordReview({record(){writes++},receipt:()=>receipt},randomUUID(),'SAME'),/unconfirmed/)
  assert.equal(writes,1)
 }
})
