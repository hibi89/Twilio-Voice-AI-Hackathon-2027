import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {randomUUID,createHmac} from 'node:crypto'
import {WebSocketServer} from 'ws'
import twilio from 'twilio'
import {session,classify} from './dialog.mjs'
import {recordReview} from './review.mjs'
import {openQueue} from './queue.mjs'
export function gateway({origin,token,number,infer,queue,onTiming,trainingDesk,trainingOrder}){
 if(trainingDesk&&(!queue||!trainingOrder))throw Error('Training scope requires a host order and a replay queue')
 if(!token||!/^https:\/\/[a-z0-9.-]+$/.test(origin)||!/^\+\d{7,15}$/.test(number))throw Error('Set PUBLIC_ORIGIN, TWILIO_AUTH_TOKEN and TWILIO_NUMBER')
 const relay=origin.replace('https:','wss:')+'/relay'
 // Separate, short-lived replay marker. Never put the SID or marker on a task.
 const retryTag=sid=>createHmac('sha256',token).update('second-count:setup:'+sid).digest('hex')
 const tickets=new Map(), calls=new Map()
 const server=createServer(async(req,res)=>{
  const deny=()=>{res.writeHead(403);res.end()}
  if(req.url!=='/incoming'||req.method!=='POST'||!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))return deny()
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>16384)return deny()}
   const params=new URLSearchParams(body)
   if(new Set(params.keys()).size!==params.size)return deny()
   const args=Object.fromEntries(params)
   if(args.To!==number||!args.CallSid||!twilio.validateRequest(token,req.headers['x-twilio-signature']||'',origin+'/incoming',args))return deny()
   // Retry the same response before setup. After consumption a duplicate cannot mint another ticket.
   const old=calls.get(args.CallSid)
   if(!old&&queue?.seenCall?.(retryTag(args.CallSid)))return deny()
   if(old&&!tickets.has(old.nonce))return deny()
   if(!old&&calls.size>=1024)return deny()
   const nonce=old?.nonce||randomUUID()
   if(!old){
    calls.set(args.CallSid,{nonce,id:randomUUID()})
    tickets.set(nonce,args.CallSid)
    setTimeout(()=>tickets.delete(nonce),60000).unref()
    setTimeout(()=>calls.delete(args.CallSid),600000).unref()
   }
   // Only the random task ID and fixed reason are written to the worklist.
   const twiml=new twilio.twiml.VoiceResponse()
   twiml.connect().conversationRelay({url:relay,language:'en-US',interruptible:'speech',reportInputDuringAgentSpeech:'speech',welcomeGreeting:'This is an AI demo. Please use fictional details only. We counted 76 distinct boxes. Are the other 24 new, or already counted?'}).parameter({name:'ticket',value:nonce})
   res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'});res.end(twiml.toString())
  }catch{deny()}
 })
 const sockets=new WebSocketServer({noServer:true,maxPayload:16384})
 server.on('upgrade',(r,s,h)=>{
  if(r.url!=='/relay'||![relay,origin+'/relay'].some(u=>twilio.validateRequest(token,r.headers['x-twilio-signature']||'',u,{})))return s.destroy()
  sockets.handleUpgrade(r,s,h,ws=>{
   let task,attempted=false
   const register=reason=>{
    attempted=true
    try{queue.noteIntent(task,reason)}catch{throw Object.assign(Error('Check session'),{review:'UNKNOWN'})}
    recordReview(queue,task,reason)
   }
   const c=trainingDesk?trainingDesk.call(trainingOrder):session(infer,queue?register:undefined,
    undefined,null,queue?reason=>queue.receipt(task,reason):undefined)
   let authorized=false
   const timer=setTimeout(()=>ws.terminate(),150000)
   ws.on('error',()=>ws.terminate())
   ws.on('close',()=>{clearTimeout(timer);c.close()
    if(authorized&&queue&&!attempted)try{queue.discardOpen(task)}catch{/* retain marker for inspection */}})
   ws.on('message',async raw=>{
    try{
     const m=JSON.parse(raw)
     if(!authorized){
      const ticket=m.customParameters?.ticket
      if(m.type!=='setup'||!m.callSid||tickets.get(ticket)!==m.callSid)return ws.close(1008)
      task=calls.get(m.callSid)?.id
      if(!task)return ws.close(1008)
      if(queue&&!queue.claimCall(retryTag(m.callSid),task))return ws.close(1008)
      tickets.delete(ticket);authorized=true
     }else if(m.type==='setup')return ws.close(1008)
     const start=performance.now()
     const result=await c.receive(m)
     if(result&&ws.readyState===1){
      ws.send(JSON.stringify(result))
      onTiming?.(Math.round(performance.now()-start))
     }
    }catch{ws.close(1003)}
   })
  })
 })
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const queue=openQueue()
 gateway({queue,onTiming:ms=>console.log(JSON.stringify({processingMs:ms})),origin:process.env.PUBLIC_ORIGIN,token:process.env.TWILIO_AUTH_TOKEN,number:process.env.TWILIO_NUMBER,
 infer:process.env.MODEL_URL&&process.env.MODEL_ID&&process.env.MODEL_TOKEN?classify:null}).listen(Number(process.env.PORT||8080),'127.0.0.1')
}
