import test from 'node:test'
import assert from 'node:assert/strict'
import {session} from './dialog.mjs'
import {seating} from './seat-domain.mjs'
import {DatabaseSync} from 'node:sqlite'
const send=(c,voicePrompt)=>c.receive({type:'prompt',last:true,voicePrompt})
for(const [phrase,action] of [['same seats','RECONCILE_BOOKINGS'],['additional seats','REQUEST_SEAT_IDS']]){
 test('seats • '+action+' • two stores, no store, no fallback',async()=>{
  const db=new DatabaseSync(':memory:')
  try{
   db.exec('CREATE TABLE seats (task TEXT PRIMARY KEY, reason TEXT NOT NULL) STRICT')
   const log=[],receipts=[]
   for(const record of [r=>log.push(r),r=>db.prepare('INSERT INTO seats VALUES (?,?)').run('hallA-08',r),null]){
    let clock=0
    const c=session(null,record,()=>clock,seating('hallA-08',76))
    await c.receive({type:'setup'})
    for(const what of ['new shipment','new seats and same seats','maybe new seats','same seats?','same boxes']){
     await send(c,phrase);await send(c,what);await send(c,'yes');assert.equal(c.receipt(),null)
    }
    await send(c,phrase);await c.receive({type:'interrupt'});await send(c,'yes')
    assert.equal(c.receipt(),null)
    await send(c,phrase);clock+=30000;await send(c,'yes');assert.equal(c.receipt(),null)
    assert.match((await send(c,phrase)).token,/76 distinct seats/)
    const answer=await send(c,'yes')
    assert.equal(answer.token.includes('Review saved'),!!record)
    await send(c,'yes')
    assert.equal(c.receipt().action,action)
    receipts.push(c.receipt())
   }
   assert.equal(log.length,1)
   assert.deepEqual(log,db.prepare('SELECT reason FROM seats').all().map(row=>row.reason))
   assert.deepEqual(receipts[0],receipts[1]);assert.deepEqual(receipts[0],receipts[2])
  }finally{db.close()}
 })
}
