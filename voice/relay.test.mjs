import test from 'node:test'
import assert from 'node:assert/strict'
import twilio from 'twilio'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {WebSocket} from 'ws'
import {gateway} from './server.mjs'
import {openQueue} from './queue.mjs'
import {session} from './dialog.mjs'
const prompt=voicePrompt=>({type:'prompt',voicePrompt,last:true})
test('conflicts, stop phrases and questions clear earlier proposals',async()=>{
 const c=session(()=>{throw Error('offline')})
 await c.receive({type:'setup'})
 for(const t of ['Please pause this whole shipment.','same boxes and new ones','why?','no','x'.repeat(205)]){
  await c.receive(prompt('new'))
  await c.receive(prompt(t))
  await c.receive(prompt('yes'))
  assert.equal(c.receipt(),null)
 }
})
test('reconnection does not inherit a stale confirmation and commits only one follow-up',async()=>{
 const original=session()
 await original.receive({type:'setup'})
 await original.receive(prompt('new'))
 assert.equal(original.close(),'UNCONFIRMED')
 const c=session()
 await c.receive({type:'setup'})
 await c.receive(prompt('yes'))
 assert.equal(c.receipt(),null)
 await c.receive(prompt('They are replacements from the previous delivery.'))
 await c.receive(prompt('yes please'))
 await c.receive(prompt('new'))
 await c.receive(prompt('yes'))
 assert.deepEqual(c.receipt(),{demo:true,reason:'SAME',status:'HELD',count:76,action:'RECONCILE_OVERLAP'})
})
test('never count a new shipment before a serial list arrives',async()=>{
 const c=session()
 await c.receive({type:'setup'})
 await c.receive(prompt('It is a new shipment.'))
 await c.receive(prompt('confirm'))
 assert.equal(c.receipt().action,'REQUEST_SERIALS')
 assert.equal(c.receipt().count,76)
})
test('interrupt cancels a slow interpretation',async()=>{
 let release
 const c=session(()=>new Promise(r=>release=r))
 await c.receive({type:'setup'})
 const late=c.receive(prompt('from our previous delivery'))
 await c.receive({type:'interrupt'})
 release('SAME')
 assert.equal(await late,null)
 assert.match((await c.receive(prompt('yes'))).token,/no current/)
 assert.equal(c.close(),'NO_CHANGE')
})
test('partials and stale confirmations cannot commit',async()=>{
 const c=session()
 await c.receive({type:'setup'})
 await c.receive({...prompt('new'),last:false})
 await c.receive(prompt('yes'));assert.equal(c.status(),'OPEN')
 await c.receive(prompt('new'));await c.receive({type:'interrupt'})
 await c.receive(prompt('yes'));assert.equal(c.status(),'OPEN')
 await c.receive(prompt('same boxes'));assert.equal(c.close(),'UNCONFIRMED')
})
test('signed inbound webhook and websocket complete one synthetic call',async t=>{
 const origin='https://voice.example.org',token=randomUUID(),number='+12025550101'
 const queue=openQueue(':memory:'), timings=[]
 t.after(()=>queue.close())
 const server=gateway({origin,token,number,queue,onTiming:n=>timings.push(n)}).listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const host='127.0.0.1:'+server.address().port
 const args={To:number,CallSid:randomUUID()}
 const post=sig=>fetch('http://'+host+'/incoming',{method:'POST',body:new URLSearchParams(args),headers:{'X-Twilio-Signature':sig}})
 assert.equal((await post('bad')).status,403)
 const response=await post(twilio.getExpectedTwilioSignature(token,origin+'/incoming',args))
 assert.equal(response.status,200)
 const xml=await response.text()
 const retry=await post(twilio.getExpectedTwilioSignature(token,origin+'/incoming',args))
 assert.equal(await retry.text(),xml)
 assert.match(xml,/ConversationRelay/)
 const ticket=xml.match(/name="ticket" value="([^"]+)"/)[1]
 const connect=async()=>{
  const socket=new WebSocket('ws://'+host+'/relay',{headers:{'X-Twilio-Signature':twilio.getExpectedTwilioSignature(token,origin+'/relay',{})}})
  await once(socket,'open')
  socket.send(JSON.stringify({type:'setup',callSid:args.CallSid,customParameters:{ticket}}))
  return socket
 }
 const s=await connect()
 t.after(()=>s.terminate())
 const say=async text=>{const p=once(s,'message');s.send(JSON.stringify(prompt(text)));return JSON.parse((await p)[0]).token}
 assert.match(await say('new'),/additional/)
 s.send(JSON.stringify({type:'interrupt'}))
 assert.match(await say('same'),/same boxes/)
 assert.match(await say('yes'),/76 distinct/)
 assert.match(await say('yes'),/already held/)
 assert.equal(queue.list().length,1)
 assert.equal(queue.list()[0].nextStep,'RECONCILE_OVERLAP')
 assert.ok(!JSON.stringify(queue.list()).includes(args.CallSid))
 assert.ok(timings.length===4&&timings.every(n=>Number.isInteger(n)&&n>=0))
 assert.equal((await post(twilio.getExpectedTwilioSignature(token,origin+'/incoming',args))).status,403)
 const replay=await connect()
 assert.equal((await once(replay,'close'))[0],1008)
})
