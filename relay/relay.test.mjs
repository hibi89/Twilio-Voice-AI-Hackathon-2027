import test from 'node:test'
import assert from 'node:assert/strict'
import twilio from 'twilio'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {WebSocket} from 'ws'
import {gateway} from './server.mjs'
import {session} from './dialog.mjs'
const prompt=voicePrompt=>({type:'prompt',voicePrompt,last:true})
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
 const server=gateway({origin,token,number}).listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const host='127.0.0.1:'+server.address().port
 const args={To:number,CallSid:randomUUID()}
 const post=sig=>fetch('http://'+host+'/incoming',{method:'POST',body:new URLSearchParams(args),headers:{'X-Twilio-Signature':sig}})
 assert.equal((await post('bad')).status,403)
 const response=await post(twilio.getExpectedTwilioSignature(token,origin+'/incoming',args))
 assert.equal(response.status,200)
 const xml=await response.text()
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
 const replay=await connect()
 assert.equal((await once(replay,'close'))[0],1008)
})
