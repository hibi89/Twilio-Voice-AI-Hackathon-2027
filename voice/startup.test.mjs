import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openQueue} from './queue.mjs'
import {inspect} from './coverage.mjs'
import {readSummary} from './summary.mjs'
for(const loss of ['sessions','tasks','retry_window','empty','unknown','old','view']){
 test('existing store refuses silent initialization after '+loss,t=>{
  const dir=mkdtempSync(join(tmpdir(),'coverage-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const p=join(dir,'local.sqlite')
  if(loss==='empty')writeFileSync(p,'')
  else if(loss==='unknown')writeFileSync(p,'invalid database')
  else{
   const q=openQueue(p),id=randomUUID()
   q.claimCall('c'.repeat(64),id)
   q.noteIntent(id,'NEW')
   q.close()
   const d=new DatabaseSync(p)
   if(loss==='old')d.exec('PRAGMA user_version=0')
   else if(loss==='view')d.exec('DROP TABLE sessions;CREATE VIEW sessions AS SELECT id,reason FROM tasks')
   else d.exec('DROP TABLE '+loss)
   d.close()
  }
  const before=readFileSync(p)
  for(const fn of [openQueue,inspect,readSummary,openQueue]){
   assert.throws(()=>fn(p))
   assert.deepEqual(readFileSync(p),before)
  }
 })
}
