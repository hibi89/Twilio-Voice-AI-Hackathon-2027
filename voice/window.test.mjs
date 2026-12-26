import test from 'node:test'
import assert from 'node:assert/strict'
import {session} from './dialog.mjs'
for(const ms of [29999,30000,30001]){
 test('confirmation age '+ms,async()=>{
  let now=1
  const log=[],c=session(null,v=>log.push(v),()=>now)
  const prompt=voicePrompt=>c.receive({type:'prompt',last:true,voicePrompt})
  await c.receive({type:'setup'})
  await prompt('new shipment')
  assert.match((await prompt('same boxes')).token,/76/)
  now+=ms
  assert.equal(c.status(),ms>=30000?'EXPIRED':'PENDING')
  const result=await prompt('yes')
  if(ms>=30000){
   assert.match(result.token,/expired/)
   await prompt('yes')
   assert.deepEqual(log,[])
   await prompt('same boxes')
   await prompt('yes')
  }
  assert.deepEqual(log,['SAME'])
 })
}
test('interruption during delayed classification discards old response',async()=>{
 let finish
 const c=session(()=>new Promise(resolve=>{finish=resolve}))
 const prompt=voicePrompt=>c.receive({type:'prompt',last:true,voicePrompt})
 await c.receive({type:'setup'})
 const old=prompt('delivery at dock five')
 await c.receive({type:'interrupt'})
 await prompt('same boxes')
 finish('NEW')
 assert.equal(await old,null)
 await prompt('confirm')
 assert.equal(c.receipt().reason,'SAME')
})
