import test from 'node:test'
import assert from 'node:assert/strict'
import {session} from './dialog.mjs'
import {predict} from './intent.mjs'
const refusal=["we haven't scanned them twice","they weren't already counted","we hadn't already counted these","I doubt it's a new shipment","it could be a new shipment","I think it's a new shipment","it's a new shipment, I suppose","I wouldn’t call these the same boxes","it may be the same boxes","we havent counted these earlier","possibly a separate shipment","we shouldn’t count the same boxes","same boxes or new shipment","I’m uncertain about this new shipment","same boxes, I guess","new shipment, I am not sure","we have not seen the same boxes","I'm leaning toward a new shipment","what if we scanned those serials twice","we haven’t already counted these"]
test('negation and uncertainty invalidate proposals before classifier and fallback',async()=>{
 for(const text of refusal){
  const writes=[];let fallback=0
  const c=session(async()=>{fallback++;return 'NEW'},r=>writes.push(r))
  const say=voicePrompt=>c.receive({type:'prompt',last:true,voicePrompt})
  await c.receive({type:'setup'})
  await say('new shipment');assert.equal(c.pending(),'NEW')
  await say(text);assert.equal(c.pending(),null,text)
  assert.equal(predict(text),'UNKNOWN',text)
  await say('yes');assert.equal(writes.length,0,text);assert.equal(fallback,0,text)
  await say('same boxes');await say('yes');assert.deepEqual(writes,['SAME'])
  c.close()
 }
})
test('remaining time is measured from the proposal and does not renew on partial speech',async()=>{
 let t=0;const c=session(null,null,()=>t)
 await c.receive({type:'setup'});await c.receive({type:'prompt',last:true,voicePrompt:'new shipment'})
 assert.equal(c.secondsLeft(),30)
 t=29700;await c.receive({type:'prompt',last:false,voicePrompt:'yes'})
 assert.equal(c.secondsLeft(),1);t=30000;assert.equal(c.secondsLeft(),0);assert.equal(c.pending(),null)
})

test('an inferred intent cannot be confirmed by yes, even if the fallback insists',async()=>{
 for(const text of ["we deny these were scanned twice","it's unlikely to be a new shipment","I'm skeptical it's a new shipment","we're guessing it's a new shipment","I question whether it's a new shipment","hardly a new shipment","we have yet to see a new shipment","there's zero evidence of a new shipment","it's a new shipment I reckon","it seems like a new shipment","delivery at dock nine","that was a repeat scan today"]){
  for(const label of ['NEW','SAME']){
   const saved=[],c=session(async()=>label,x=>saved.push(x))
   const say=voicePrompt=>c.receive({type:'prompt',last:true,voicePrompt})
   await c.receive({type:'setup'})
   await say('same boxes');await say(text);await say('yes')
   assert.equal(c.pending(),null,text);assert.deepEqual(saved,[],text)
   await say('new shipment');await say('confirm');assert.deepEqual(saved,['NEW'])
   c.close()
  }
 }
})
