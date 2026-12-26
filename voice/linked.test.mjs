import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import twilio from 'twilio'
import {gateway} from './server.mjs'
import {inspect} from './coverage.mjs'
import {openQueue} from './queue.mjs'

import {reviewDesk} from './desk.mjs'
test('Host-scoped repeat calls over signed local HTTP and WebSocket',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'linked-'))
 const token=randomUUID(),number='+12025550101',origin='https://relay.example.org'
 async function attempt(rev,reason){
 const sid=randomUUID()
 const queue=openQueue(join(dir,'replay.sqlite')),trainingDesk=reviewDesk(join(dir,'desk.sqlite'))
 const server=gateway({origin,token,number,queue,trainingDesk,trainingOrder:{tenant:'SIM',po:'PO-8',rev}}).listen(0,'127.0.0.1')
 let socket
 try{
  await once(server,'listening')
   const host='127.0.0.1:'+server.address().port
  const args={To:number,CallSid:sid}
  const res=await fetch('http://'+host+'/incoming',{method:'POST',body:new URLSearchParams(args),headers:{'X-Twilio-Signature':twilio.getExpectedTwilioSignature(token,origin+'/incoming',args)}})
  assert.equal(res.status,200)
  const ticket=(await res.text()).match(/name="ticket" value="([^"]+)"/)[1]
  socket=new WebSocket('ws://'+host+'/relay',{headers:{'X-Twilio-Signature':twilio.getExpectedTwilioSignature(token,origin+'/relay',{})}})
  await once(socket,'open')
  const send=m=>socket.send(JSON.stringify(m))
  send({type:'setup',callSid:sid,customParameters:{ticket}})
  async function say(voicePrompt){
   const event=once(socket,'message',{signal:AbortSignal.timeout(2500)})
   send({type:'prompt',voicePrompt,last:true})
   return JSON.parse((await event)[0]).token
  }

  await say('new shipment')
  send({type:'interrupt'})
  assert.match(await say('yes'),/no current proposal/)
  assert.match(await say(reason),/Save this for review/)
  const first=await say('yes')
  const next=await say('yes')
  return {first,next,count:trainingDesk.count()}
 }finally{
  socket?.terminate();server.closeAllConnections()
  await new Promise(r=>server.close(r))
  queue.close();trainingDesk.close()
 }
 }
 try{
 const a=await attempt(1,'same boxes'),b=await attempt(1,'same boxes'),c=await attempt(1,'new shipment'),d=await attempt(2,'new shipment')
 assert.deepEqual([a,b,c,d].map(x=>x.count),[1,1,1,2])
 assert.match(a.first,/Review saved/)
 assert.match(b.first,/No new request/)
 assert.match(c.first,/different correction/)
 assert.match(d.first,/Review saved/)
 console.log(JSON.stringify({a,b,c,d}))
 }finally{rmSync(dir,{recursive:true,force:true})}
})
