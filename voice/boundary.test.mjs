import test from 'node:test'
import assert from 'node:assert/strict'
import {session} from './dialog.mjs'
const prompt=(voicePrompt,last=true)=>({type:'prompt',voicePrompt,last})
const unsafe=[
 ['relay error',{type:'error',description:'test'}],
 ['partial refusal',prompt('No',false)],
 ['partial conflict',prompt('maybe new or same',false)],
 ['partial correction',prompt('same boxes',false)],
 ['malformed final',{type:'prompt',last:true}],
 ['empty final',prompt(' ')],
 ['ambiguous final',prompt('I am not certain')],
 ['partial stop',prompt('Wait',false)],
 ['bad last flag',prompt('yes',1)]
]
for(const [name,msg] of unsafe)test('invalidate proposal on '+name,async()=>{
 const log=[]
 const c=session(null,v=>log.push(v))
 await c.receive({type:'setup'})
 await c.receive(prompt('new shipment'))
 await c.receive(msg)
 await c.receive(prompt('yes'))
 assert.deepEqual(log,[])
 assert.equal(c.receipt(),null)
 await c.receive(prompt('same boxes'));await c.receive(prompt('yes'))
 assert.deepEqual(log,['SAME'])
})
test('partial yes cannot commit and final yes can',async()=>{
 const log=[],c=session(null,x=>log.push(x))
 await c.receive({type:'setup'});await c.receive(prompt('new'))
 await c.receive(prompt('yes',false));assert.deepEqual(log,[])
 await c.receive(prompt('yes'));assert.deepEqual(log,['NEW'])
})
test('a late model cannot rearm a failed delivery',async()=>{
 let done
 const c=session(()=>new Promise(r=>done=r))
 await c.receive({type:'setup'})
 const pending=c.receive(prompt('load at dock five'))
 await c.receive({type:'error'})
 done('NEW')
 assert.equal(await pending,null)
 await c.receive(prompt('yes'))
 assert.equal(c.receipt(),null)
})

test('preflight does not print credentials or imply a successful call',async()=>{
 const {readiness}=await import('./preflight.mjs')
 const origin='https://relay.example.org',secret=crypto.randomUUID()
 const env={PUBLIC_ORIGIN:origin,TWILIO_NUMBER:'+12025550101',TWILIO_AUTH_TOKEN:secret}
 const report=readiness(env)
 assert.equal(report.localConfigPresent,true)
 assert.equal(report.fallback,'off')
 assert.ok(report.unverified.includes('judge access'))
 for(const v of Object.values(env))assert.ok(!JSON.stringify(report).includes(v))
 for(const failure of [{MODEL_ID:'incomplete'},{PORT:'0'},{TWILIO_AUTH_TOKEN:''},{PUBLIC_ORIGIN:'https://user:secret@localhost'}]){
  assert.equal(readiness({...env,...failure}).localConfigPresent,false)
 }
})
