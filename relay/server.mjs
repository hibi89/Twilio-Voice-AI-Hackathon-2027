import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import twilio from 'twilio'
import {session,classify} from './dialog.mjs'
export function gateway({origin,token,number,infer}){
 if(!token||!/^https:\/\/[a-z0-9.-]+$/.test(origin)||!/^\+\d{7,15}$/.test(number))throw Error('Set PUBLIC_ORIGIN, TWILIO_AUTH_TOKEN and TWILIO_NUMBER')
 const relay=origin.replace('https:','wss:')+'/relay'
 const tickets=new Map()
 const server=createServer(async(req,res)=>{
  const deny=()=>{res.writeHead(403);res.end()}
  if(req.url!=='/incoming'||req.method!=='POST'||!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))return deny()
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>16384)return deny()}
   const args=Object.fromEntries(new URLSearchParams(body))
   if(args.To!==number||!args.CallSid||!twilio.validateRequest(token,req.headers['x-twilio-signature']||'',origin+'/incoming',args))return deny()
   const nonce=randomUUID()
   tickets.set(nonce,args.CallSid)
   setTimeout(()=>tickets.delete(nonce),60000).unref()
   const twiml=new twilio.twiml.VoiceResponse()
   twiml.connect().conversationRelay({url:relay,language:'en-US',interruptible:'speech',welcomeGreeting:'This is an AI demo. Please use fictional details only. We counted 76 distinct boxes. Are the other 24 new, or already counted?'}).parameter({name:'ticket',value:nonce})
   res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'});res.end(twiml.toString())
  }catch{deny()}
 })
 const sockets=new WebSocketServer({noServer:true,maxPayload:16384})
 server.on('upgrade',(r,s,h)=>{
  if(r.url!=='/relay'||![relay,origin+'/relay'].some(u=>twilio.validateRequest(token,r.headers['x-twilio-signature']||'',u,{})))return s.destroy()
  sockets.handleUpgrade(r,s,h,ws=>{
   const c=session(infer)
   let authorized=false
   const timer=setTimeout(()=>ws.terminate(),150000)
   ws.on('error',()=>ws.terminate())
   ws.on('close',()=>{clearTimeout(timer);c.close()})
   ws.on('message',async raw=>{
    try{
     const m=JSON.parse(raw)
     if(!authorized){
      const ticket=m.customParameters?.ticket
      if(m.type!=='setup'||!m.callSid||tickets.get(ticket)!==m.callSid)return ws.close(1008)
      tickets.delete(ticket);authorized=true
     }else if(m.type==='setup')return ws.close(1008)
     const result=await c.receive(m)
     if(result&&ws.readyState===1)ws.send(JSON.stringify(result))
    }catch{ws.close(1003)}
   })
  })
 })
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 gateway({origin:process.env.PUBLIC_ORIGIN,token:process.env.TWILIO_AUTH_TOKEN,number:process.env.TWILIO_NUMBER,
 infer:process.env.MODEL_URL&&process.env.MODEL_ID&&process.env.MODEL_TOKEN?classify:null}).listen(Number(process.env.PORT||8080),'127.0.0.1')
}
