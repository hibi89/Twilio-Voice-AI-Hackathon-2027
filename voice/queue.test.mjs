import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {session} from './dialog.mjs'
import {predict} from './intent.mjs'
import {openQueue} from './queue.mjs'
const prompt=voicePrompt=>({type:'prompt',last:true,voicePrompt})
test('saved synthetic task survives reopen and only one reviewer can mark it reviewed',t=>{
 const dir=mkdtempSync(join(tmpdir(),'second-count-test-'))
 const path=join(dir,'demo.sqlite')
 const id=randomUUID()
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 let q=openQueue(path)
 try{
  q.claimCall('a'.repeat(64),id)
  q.noteIntent(id,'NEW')
  q.record(id,'NEW')
  for(let i=0;i<100;i++)q.record(id,'NEW')
  assert.throws(()=>q.record(id,'SAME'))
  assert.throws(()=>q.record(randomUUID(),'untrusted free text'))
  assert.throws(()=>q.record('not a UUID','NEW'))
 }finally{q.close()}
 q=openQueue(path)
 const q2=openQueue(path)
 try{
  assert.deepEqual(q.list().map(r=>({...r})),[{id,reason:'NEW',distinctBoxes:76,nextStep:'REQUEST_SERIALS',state:'PENDING'}])
  assert.equal(q.markReviewed(id),true)
  assert.equal(q2.markReviewed(id),false)
  assert.equal(q2.list()[0].state,'REVIEWED')
 }finally{q2.close();q.close()}
})
test('storage failure cannot sound like a successful confirmation',async()=>{
 const c=session(null,()=>{throw Error('offline')})
 await c.receive({type:'setup'})
 await c.receive(prompt('new shipment'))
 assert.match((await c.receive(prompt('yes'))).token,/could not save/)
 assert.equal(c.receipt(),null)
 assert.match((await c.receive(prompt('yes'))).token,/no current/)
})
test('a classifier cannot override refusal, conflicting choices or an expired proposal',async()=>{
 const saved=[]
 const c=session(async()=> 'NEW',v=>saved.push(v))
 await c.receive({type:'setup'})
 for(const text of ['no','not new','never do that','I am not sure','same and new','stop','cancel','wait']){
  await c.receive(prompt('new shipment'))
  await c.receive(prompt(text))
  await c.receive(prompt('yes'))
 }
 assert.deepEqual(saved,[])
})
test('late result cannot replace a correction or add a task after hangup',async()=>{
 const saved=[]
 let resolve
 const c=session(()=>new Promise(r=>resolve=r),v=>saved.push(v))
 await c.receive({type:'setup'})
 const pending=c.receive(prompt('the next delivery'))
 await c.receive(prompt('same'))
 await c.receive(prompt('confirm'))
 c.close()
 resolve('NEW')
 assert.equal(await pending,null)
 assert.deepEqual(saved,['SAME'])
})
test('free phrasing is routed locally or left ambiguous',()=>{
 const cases={
  SAME:['we scanned those serials twice','that was a repeat scan today','already listed in our manifest','the same boxes as before'],
  NEW:['this is another truck with more cartons','a fresh load just arrived today','we received a separate shipment','they are tracking a second delivery'],
  UNKNOWN:['delivery arrived','these serials are different','are they extra boxes?','new boxes or duplicates','where is the truck','the truck broke down','maybe a new shipment','not a new shipment','please release a new shipment']
 }
 for(const [expected,phrases] of Object.entries(cases))for(const phrase of phrases)assert.equal(predict(phrase),expected,phrase)
})
test('a question is not authorization, even when the optional fallback guesses NEW',async()=>{
 const c=session(async()=> 'NEW')
 await c.receive({type:'setup'})
 for(const msg of ['Yes?','Is this a new shipment','could you please release the boxes','these aren’t extra boxes']){
  await c.receive(prompt('new'))
  await c.receive(prompt(msg))
  await c.receive(prompt('yes'))
  assert.equal(c.receipt(),null)
 }
})
test('natural correction routes without a model endpoint and holds 76',async()=>{
 const c=session()
 await c.receive({type:'setup'})
 assert.match((await c.receive(prompt('we received a separate shipment'))).token,/additional/)
 await c.receive({type:'interrupt'})
 assert.match((await c.receive(prompt('we scanned those serials twice'))).token,/same boxes/)
 await c.receive(prompt('confirm'))
 assert.equal(c.receipt().action,'RECONCILE_OVERLAP')
 assert.equal(c.receipt().count,76)
})
test('a classification result alone cannot create a follow-up',async()=>{
 const saved=[]
 const c=session(async()=> 'NEW',reason=>saved.push(reason))
 await c.receive({type:'setup'})
 await c.receive(prompt('the next delivery'))
 assert.deepEqual(saved,[])
 await c.receive(prompt('yes'))
 assert.deepEqual(saved,[])
 await c.receive(prompt('new shipment'))
 await c.receive(prompt('yes'))
 await c.receive(prompt('yes'))
 assert.deepEqual(saved,['NEW'])
})
