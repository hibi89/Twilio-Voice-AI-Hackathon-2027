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
import {openQueue} from './queue.mjs'

test('signed loopback • interrupt, relay fault, hangup and restart with one private worklist',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'relay-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const path=join(dir,'queue.sqlite')
 const origin='https://relay.example.org',token=randomUUID(),number='+12025550101'
 const ids=[randomUUID(),randomUUID(),randomUUID()]
 const phrase='new shipment'
 async function cycle(run){
  const queue=openQueue(path)
  const server=gateway({origin,token,number,queue}).listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  const sockets=[]
  const post=async CallSid=>{
   const args={To:number,CallSid}
   return fetch('http://'+host+'/incoming',{method:'POST',body:new URLSearchParams(args),headers:{'X-Twilio-Signature':twilio.getExpectedTwilioSignature(token,origin+'/incoming',args)}})
  }
  const open=async callSid=>{
   const response=await post(callSid)
   assert.equal(response.status,200)
   const xml=await response.text()
   assert.match(xml,/reportInputDuringAgentSpeech="speech"/)
   assert.match(xml,/interruptible="speech"/)
   const ticket=xml.match(/name="ticket" value="([^"]+)"/)[1]
   const socket=new WebSocket('ws://'+host+'/relay',{headers:{'X-Twilio-Signature':twilio.getExpectedTwilioSignature(token,origin+'/relay',{})}})
   sockets.push(socket)
   await once(socket,'open')
   const send=m=>socket.send(JSON.stringify(m))
   send({type:'setup',callSid,customParameters:{ticket}})
   return {
    send,
    async say(voicePrompt){
     const pending=once(socket,'message')
     send({type:'prompt',voicePrompt,last:true})
     return JSON.parse((await pending)[0]).token
    },
    async close(){const p=once(socket,'close');socket.close();await p}
   }
  }
  try{await run({queue,open,post})}finally{
   sockets.forEach(s=>s.terminate())
   server.closeAllConnections()
   await new Promise(r=>server.close(r));queue.close()
  }
 }
 await cycle(async({open,queue})=>{
  const a=await open(ids[0])
  await a.say(phrase);await a.close()
  const b=await open(ids[1])
  assert.match(await b.say('yes'),/no current/)
  for(const event of [{type:'interrupt'},{type:'error'},{type:'prompt',last:false,voicePrompt:'no'}]){
   await b.say(phrase);b.send(event)
   assert.match(await b.say('yes'),/no current/)
  }
  assert.equal(queue.list().length,0)
  await b.say('same boxes');assert.match(await b.say('yes'),/Review saved/)
  await b.close()
 })
 await cycle(async({open,post,queue})=>{
  for(const id of ids.slice(0,2))assert.equal((await post(id)).status,403)
  const c=await open(ids[2])
  await c.say('yes')
  assert.equal(queue.list().length,1)
  assert.equal(queue.list()[0].reason,'SAME')
  await c.close()
 })
 const db=readFileSync(path)
 for(const field of [...ids,phrase,number,token,'same boxes'])assert.equal(db.includes(field),false)
})
test('two connections cannot claim one retry marker',t=>{
 const dir=mkdtempSync(join(tmpdir(),'relay-'))
 const path=join(dir,'db.sqlite'),a=openQueue(path),b=openQueue(path)
 t.after(()=>{a.close();b.close();rmSync(dir,{recursive:true,force:true})})
 const key='a'.repeat(64)
 assert.equal(a.claimCall(key),true)
 assert.equal(b.claimCall(key),false)
 assert.equal(b.seenCall(key),true)
 assert.throws(()=>a.claimCall('raw-value'))
 assert.deepEqual(a.list(),[])
})
