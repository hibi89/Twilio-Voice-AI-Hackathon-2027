// Read-only. No network calls, database writes or printed credentials.
import {pathToFileURL} from 'node:url'
export function readiness(env){
 const config={
  origin:/^https:\/\/[a-z0-9.-]+$/.test(env.PUBLIC_ORIGIN||''),
  inboundNumber:/^\+[1-9]\d{6,14}$/.test(env.TWILIO_NUMBER||''),
  signingToken:Boolean(env.TWILIO_AUTH_TOKEN?.trim()),
  loopbackPort:Number.isInteger(Number(env.PORT||8080))&&Number(env.PORT||8080)>0&&Number(env.PORT||8080)<=65535
 }
 const values=[env.MODEL_URL,env.MODEL_TOKEN,env.MODEL_ID]
 let fallback='off'
 if(values.some(Boolean)){
  fallback='incomplete or invalid'
  try{
   const url=new URL(env.MODEL_URL)
   if(url.protocol==='https:'&&!url.username&&!url.password&&values.every(s=>s?.trim()))fallback='configured'
  }catch{}
 }
 return {config,fallback,localConfigPresent:Object.values(config).every(Boolean)&&fallback!=='incomplete or invalid',
  unverified:['public routing and TLS','provider credentials and number ownership','account eligibility and cost','inbound speech and interruption','judge access']}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=readiness(process.env)
 console.log(JSON.stringify(report,null,2))
 if(!report.localConfigPresent)process.exitCode=2
}
