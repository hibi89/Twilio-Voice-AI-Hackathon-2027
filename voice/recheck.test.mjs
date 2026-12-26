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
const text={SAME:'same boxes',NEW:'new shipment'}
async function probe(mode,reason,retry){
 const dir=mkdtempSync(join(tmpdir(),'voice-recheck-'))
 const path=join(dir,'work.sqlite'),db=openQueue(path)
 const token=randomUUID(),number='+12025550101',origin='https://relay.example.org',sid=randomUUID()
 const other=reason==='NEW'?'SAME':'NEW'
 let attempts=0,reads=0
 const queue={...db,record(id,r){
  attempts++
  if(attempts!==1||mode==='normal')return db.record(id,r)
  if(mode!=='absent')db.record(id,mode==='conflict'?other:r)
  if(mode==='reviewed')db.markReviewed(id)
  throw Error('lost response')
 },receipt(id,r){
  reads++
  if(mode==='lost'||(reads===1&&['recover','reviewed'].includes(mode)))throw Error('unknown')
  return db.receipt(id,r)
 }}
 const server=gateway({origin,token,number,queue}).listen(0,'127.0.0.1')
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
  assert.match(await say(text[reason]),/Save this for review/)
  const first=await say('yes')
  send({type:'interrupt'})
  const again=await say(text[retry])
  const last=await say('yes')
  const rows=db.list().map(({reason,state})=>({reason,state}))
  const flags=inspect(path).exceptions.map(x=>x.state)
  assert.deepEqual(flags,mode==='absent'?['MISSING_TASK']:mode==='conflict'?['CONFLICT']:[])
  return {mode,reason,retry,first,again,last,rows,attempts,reads,flags}
 }finally{
  socket?.terminate()
  server.closeAllConnections()
  await new Promise(r=>server.close(r))
  db.close()
  try{
   const bytes=readFileSync(path)
   for(const s of [sid,number,token,...Object.values(text)])assert.equal(bytes.includes(s),false)
  }finally{rmSync(dir,{recursive:true,force:true})}
 }
}
for(const mode of ['normal','absent','lost','conflict','recover','reviewed'])for(const reason of Object.keys(text))for(const retry of Object.keys(text)){
 test('review retry '+[mode,reason,retry].join(' '),async()=>{
  const result=await probe(mode,reason,retry)
  console.log('RESULT '+JSON.stringify(result))
  const {first,again,last,rows,attempts}=result
  assert.equal(attempts,1)
  const other=reason==='NEW'?'SAME':'NEW'
  assert.deepEqual(rows,mode==='absent'?[]:[{reason:mode==='conflict'?other:reason,state:mode==='reviewed'?'REVIEWED':'PENDING'}])
  assert.match(first,mode==='normal'?/Review saved/:mode==='conflict'?/different correction/:/could not confirm/)
  assert.doesNotMatch(again+last,/Save this for review|Review saved|review completed/i)
  if(['recover','reviewed'].includes(mode)){
   assert.match(again,/earlier review request/i)
   assert.ok(again.includes(text[reason])&&!again.includes(text[other]))
  }
  if(['absent','lost','conflict'].includes(mode))for(const answer of [again,last])assert.match(answer,mode==='conflict'?/different correction/:/could not confirm/)
 })
}
