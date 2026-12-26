(()=>{
 const root=document.documentElement,system=matchMedia('(prefers-color-scheme:dark)')
 const key='second:studio:v1'
 let choice
 try{choice=localStorage.getItem(key)}catch{}
 const apply=()=>{
  const dark=choice!=='light'
  root.dataset.theme=dark?'dark':'light'
  const btn=document.getElementById('theme')
  if(btn){btn.title=dark?'Use light mode':'Use dark mode';btn.setAttribute('aria-label',btn.title)}
 }
 apply()
 system.addEventListener('change',apply)
 document.addEventListener('DOMContentLoaded',()=>{
  apply()
  document.getElementById('theme').onclick=()=>{
   choice=root.dataset.theme==='dark'?'light':'dark'
   try{localStorage.setItem(key,choice)}catch{}
   apply()
  }
 })
})()
;

const el=s=>document.querySelector(s)
// Event animation, never a microphone trace. A single generation runs per transition.
const wave=el('#ribbon'),osc=wave.getContext('2d'),motion=matchMedia('(prefers-reduced-motion: reduce)')
let sweepId=0,phase=0,cut=false,written=false,lastWidth=0,lastHeight=0,waveTone=0
function printWave(p=1){
 const w=wave.clientWidth,h=wave.clientHeight
 if(!w||!h)return
 const scale=Math.min(2.5,devicePixelRatio||1)
 if(wave.width!==Math.round(w*scale)||wave.height!==Math.round(h*scale)){wave.width=Math.round(w*scale);wave.height=Math.round(h*scale)}
 const g=osc,light=document.documentElement.dataset.theme==='light'
 g.setTransform(scale,0,0,scale,0,0)
 g.clearRect(0,0,w,h)
 const mid=h*.49,t=phase*.91+1.35*(1-p)
 const glow=g.createRadialGradient(w*.53,mid,0,w*.53,mid,w*.48)
 glow.addColorStop(0,light?'rgba(255,108,56,.14)':'rgba(247,67,28,.13)');glow.addColorStop(1,'rgba(247,74,26,0)')
 g.save();g.translate(0,mid);g.scale(1,.79*h/w);g.translate(0,-mid);g.fillStyle=glow;g.fillRect(0,-w,w,w*2);g.restore()
 const faint=light?'#3d3934':'#ffeada'
 g.fillStyle=faint
 const divs=Math.floor(w/5.7)
 for(let j=0;j<=divs;j++){
  const x=j*w/divs
  g.globalAlpha=j%10===0?.46:.23
  g.fillRect(x,h*.887,j%10===0?1.15:.8,j%10===0?9:j%5===0?6:3)
 }
 g.globalAlpha=.17;g.fillRect(0,mid,w,.8)
 const bg=g.createLinearGradient(0,0,w,0)
 const stops=light?['#973115','#ed330b','#e34e20','#b82b0e','#df4911','#cc4711']:['#cd3717','#ff512a','#ff8c4f','#ffdbaf','#ff653b','#f14024']
 for(let j=0;j<stops.length;j++)bg.addColorStop(j/(stops.length-1),stops[j])
 g.strokeStyle=bg
 const tau=Math.PI*2,n=66,peak=(x,b,s)=>Math.exp(-((x-b)**2)/(2*s*s))
 for(let line=0;line<=n;line++){
  const f=line/n,c=f-.5
  g.globalAlpha=(.25+.46*Math.pow(Math.abs(c)*2,2))*(light?.85:1)
  g.lineWidth=(line%7===0?1.25:.75)
  g.beginPath()
  for(let i=0;i<=Math.ceil(w);i+=1.8){
   const s=i/w
   const shape=.68*peak(s,.29,.109)+.97*peak(s,.575,.16)+.26*peak(s,.846,.055)
   const rise=1-.23*(1-p)*Math.cos(tau*s*2)
   const scale=shape*Math.sin(Math.PI*s)**.64*(cut&&s>.61?0.019:1)*(written?.64:1)*rise
   const a=(s*2.93+.33*c+.029*t+.11*Math.cos(t+s*3))*tau
   const b=(s*1.36-.79*c-.025*t)*tau
   const y=mid-h*.26*scale*(.81*Math.sin(a)+.52*Math.sin(b)+.17*Math.cos(2*a+c*3)-c*.3)
   if(i===0)g.moveTo(i,y)
   else if(cut&&s>.61&&s<.61+1.8/w)g.moveTo(i,y)
   else g.lineTo(i,y)
  }
  g.stroke()
 }
 g.globalAlpha=1
 const x=w*(cut?.61:written?.906:.16+.565*p),fact=light?'#bf3208':'#ff653f'
 g.fillStyle=fact;g.fillRect(x-1,h*.885,2,12)
 if(cut){
  g.save();g.setLineDash([3,3]);g.strokeStyle=fact;g.lineWidth=1.2
  g.beginPath();g.moveTo(x,33);g.lineTo(x,h*.88);g.stroke();g.restore()
  g.fillStyle=fact;g.beginPath();g.arc(x,mid,4,0,tau);g.fill()
 }
}
function animateWave(){
 cancelAnimationFrame(sweepId)
 const now=performance.now()
 function frame(t){
  const v=Math.max(0,Math.min(1,(t-now)/870))
  printWave(1-(1-v)**3)
  if(v<1&&!motion.matches)sweepId=requestAnimationFrame(frame)
 }
 if(motion.matches||document.hidden)printWave()
 else sweepId=requestAnimationFrame(frame)
}
new ResizeObserver(()=>printWave()).observe(wave)
new MutationObserver(()=>printWave()).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
function syncStage(saved,blocked,pending){
 const seq=el('#log').querySelectorAll('p').length
 phase=seq===1?1:seq
 if(saved||pending)el('#voided').hidden=true
 cut=!!blocked;written=!!saved
 const channel=el('.wave-label')
 channel.firstElementChild.textContent=saved?'ONE REQUEST':cut?'NO ACTIVE QUESTION':pending?'AWAITING YES':'AGENT'
 channel.lastElementChild.textContent='TURN '+String(seq).padStart(2,'0')
 el('#cutmark').hidden=!blocked
 el('#soundstage').dataset.state=saved?'saved':blocked?'interrupted':'open'
 const head=el('#headline')
 if(!pending&&!saved&&!blocked){
  head.replaceChildren('Which “',Object.assign(document.createElement('em'),{textContent:'yes'}),'” counts?')
  el('#hint').textContent='Interrupt the agent. What happens if you say yes a second too late?'
 }else if(pending){head.textContent=pending==='NEW'?'New shipment?':'Same boxes?'}
 else if(saved){head.textContent='One request saved.';el('#hint').textContent=(tasks[0]==='SAME'?'Check the repeated labels.':'Ask for the new serials.')+' 76 labels. No payment.'}
 else if(mode==='Confirmation ignored'&&lastEvent==='interruption'){head.textContent='That “yes” was late.';el('#hint').textContent='No active question. No request saved. Make a fresh correction.'}
 else if(mode==='Interrupted · proposal cleared'){head.textContent='Question cancelled.';el('#hint').textContent='The caller interrupted. Try answering the old question.'}
 el('#proposal').dataset.roll=saved?'saved':blocked?'blocked':'open'
 document.body.dataset.saved=String(saved)
 animateWave()
}
function indicator(){
 const manual=el('#guide').dataset.manual==='yes'
 el('#step').textContent=manual?'Manual mode':step===5?'Replay complete':String(step).padStart(2,'0')+'  /  05'
 el('#advance').textContent=manual?'Restart replay':['Start replay','Interrupt','Try a late “yes”','Say “same boxes”','Confirm correction','Replay again'][step]
 for(const [i,n] of Array.from(el('#meter').children).entries()){n.className=i<step?'past':''}
 el('#meter').style.visibility=manual?'hidden':'visible'
}


// Keep the newest complete exchange in view. Earlier messages remain scrollable.
const scrollNewest=()=>{
 const log=el('#log')
 log.style.removeProperty('--spare')
 const entries=Array.from(log.children)
 if(entries.length<2||log.scrollHeight<=log.clientHeight){log.scrollTop=0;return}
 const bottom=entries.at(-1).offsetTop+entries.at(-1).offsetHeight
 let first=entries.at(-1)
 for(const item of entries.toReversed()){
  if(bottom-item.offsetTop>log.clientHeight-14)break
  first=item
 }
 const top=Math.max(0,first.offsetTop-6)
 log.style.setProperty('--spare',Math.max(0,top+log.clientHeight-log.scrollHeight+2)+'px')
 log.scrollTop=top
}
new ResizeObserver(scrollNewest).observe(el('#log'))
const explain=()=>{
 const aside=document.createElement('div')
 aside.id='pathHelp'
 aside.innerHTML='<strong>Follow the exchange</strong><span>New shipment　→　Interrupt　→　Yes</span><span>Then correct the record and confirm again.</span>'
 el('#log').append(aside)
}
let c,tasks,offset,step=0,mode='',lastEvent='',generation=0
function put(role,text){
 const p=document.createElement('p'),who=document.createElement('small')
 who.textContent=role;p.append(who,document.createTextNode(text))
 if(role==='CALLER')p.className='caller'
 if(role==='EVENT')p.className='event'
 el('#pathHelp')?.remove();const log=el('#log');log.append(p);scrollNewest()
}
function clock(){const n=c.secondsLeft();el('#remaining').textContent=n?n+' s left':''}
function draw(){
 const status=c.status(),pending=c.pending()
 const saved=tasks.length>0
 const blocked=!saved&&(status==='EXPIRED'||(status==='OPEN'&&mode))
 
 el('#recover').hidden=!(blocked && step===0)
 el('.transcript').dataset.pending=String(!!pending)
 el('#summary').dataset.mode=saved?'saved':blocked?'blocked':'open'
 el('#headline').textContent=saved?'Saved for review · '+(tasks[0]==='NEW'?'New shipment':'Same boxes'):pending?'Confirm: '+(pending==='NEW'?'New shipment':'Same boxes'):status==='EXPIRED'?'Confirmation expired':mode||'No correction yet'
 const action=tasks[0]==='NEW'?'Request new serial numbers.':'Reconcile duplicate claims.'
 el('#hint').textContent=saved?(lastEvent?'After '+lastEvent+' · ':'')+action+' No payment made.':pending?'Yes saves one request. Interrupt clears it.':mode==='Confirmation ignored'&&lastEvent?'No request saved after '+lastEvent+'. State the correction again.':status==='EXPIRED'?'Nothing saved. Repeat the correction to start a new 30-second window.':'Say “same boxes” or “new shipment” before confirming.'
 clock()

 el('#state').textContent=({EXPIRED:'Expired · ask again',OPEN:'None',HELD:'Saved for review',PENDING:'Awaiting confirmation'})[c.status()]
 el('#count').textContent=String(tasks.length)
 el('#count + span').textContent=tasks.length===1?'Review request':'Review requests'
 el('#next').textContent=tasks[0]==='NEW'?'Request serial numbers':tasks[0]==='SAME'?'Reconcile duplicate claims':
  pending?'Confirm or interrupt':blocked?'Ask for the correction again':'Clarify the 24 disputed boxes'
 syncStage(saved,blocked,pending)
}
async function start(){
 el('#voided').hidden=true;el('#voided').textContent='';const g=++generation;step=0;mode='';lastEvent='';el('#guide').dataset.manual='no';guide();c?.close();tasks=[];offset=0;el('#log').replaceChildren();el('input').value=''
 c=session(null,r=>tasks.push(r),()=>performance.now()+offset)
 await c.receive({type:'setup'})
 if(g!==generation)return
 put('AGENT','We counted 76 distinct boxes. Are the other 24 new, or already counted?');explain();draw()
}
async function send(text){
 const g=generation
 if(c.status()==='EXPIRED')lastEvent='expiry'
 if(!text.trim())return
 put('CALLER',text)
 const reply=await c.receive({type:'prompt',last:true,voicePrompt:text})
 if(g!==generation)return
 if(reply)put('AGENT',reply.token)
 mode=c.status()==='OPEN'?(reply?.token.includes('no current')?'Confirmation ignored':reply?.token.includes('expired')?'Confirmation expired':'Clarification needed'):''
 draw()
}
const path=['New shipment','Interrupt','Yes','Same boxes','Yes']
function guide(){indicator()}
function manual(){el('#guide').dataset.manual='yes';step=0;guide()}
async function cancel(error=false){
 const prior=c.pending()
 const g=generation
 await c.receive({type:error?'error':'interrupt'})
 if(g!==generation)return
 if(prior&&!tasks.length){
  el('#voided').textContent='Cancelled: '+(prior==='NEW'?'New shipment':'Same boxes')+' → Save for review?  /  A new confirmation is required.'
  el('#voided').hidden=false
 }
 if(!tasks.length)lastEvent=error?'relay failure':'interruption'
 mode=error?'Relay error · proposal cleared':'Interrupted · proposal cleared'
 put('EVENT',tasks.length?'The saved request is unchanged.':error?'Relay error. Repeat the correction.':'Caller interrupted. Any pending suggestion was cleared.')
 draw()
}
let advancing=false
el('#advance').onclick=async()=>{
 if(advancing)return
 advancing=true
 try{
  if(step===0||step===5)await start()
  const g=generation
  if(step===1)await cancel()
  else await send(path[step])
  if(g!==generation)return
  if(step===4&&tasks.length!==1){manual();draw();return}
  step++;guide()
 }finally{advancing=false}
}
el('#reset').onclick=()=>{resetEvidence();start()}
el('form').onsubmit=e=>{e.preventDefault();manual();send(el('input').value);el('input').value=''}
for(const b of document.querySelectorAll('.chips button, #recover button'))b.onclick=()=>{manual();send(b.textContent)}
el('#interrupt').onclick=()=>{manual();cancel()}
el('#fault').onclick=()=>{manual();cancel(true)}
el('#delay').onclick=()=>{manual();offset+=30000;if(c.status()==='EXPIRED')lastEvent='expiry';put('EVENT','30 seconds passed. Expired proposals must be stated again.');draw()}
start()
setInterval(()=>{clock();if(c.status()==='EXPIRED'&&!el('#state').textContent.startsWith('Expired')){lastEvent='expiry';manual();draw()}},250)

// Isolated receipt exercise. Same session handler as the rehearsal above.
// One simulated source per attempt. No dial, network, timer, new intent, or durable storage.
let ackRun=null,seqAck=0
const ackCtl=()=>[...el('#incident').querySelectorAll('button')]
function resetEvidence(){
 ackRun?.call.close()
 ackRun=null
 el('#incident').hidden=true
 el('#drop').textContent='Lose the reply'
 el('#drop').disabled=false
}
function receiptStatus(run,reason){
 run.lookups++
 if(run.mode==='offline')return 'UNKNOWN'
 if(run.entries.length!==1)return 'UNKNOWN'
 const rec=run.entries[0]
 // Simulate receiving an unrelated, stale reply without modifying the saved row.
 const seen=run.mode==='wrong'?{...rec,version:1,reason:'NEW'}:rec
 return seen.task===run.task&&seen.version===run.version&&seen.reason===reason?'MATCH':'CONFLICT'
}
function showAck(run){
 if(ackRun!==run)return
 const ok=!!run.call.receipt(),conflict=run.mode==='wrong'
 const r=el('#incident')
 r.dataset.result=ok?'matched':conflict?'mismatch':'unknown'
 r.hidden=false;el('#drop').disabled=false;el('#drop').textContent='Restart exercise'
 el('#taskAck').textContent=run.task+' · v2 · Same boxes'
 el('#ackWrites').textContent=run.writes+' save attempt'+(run.writes===1?'':'s')+' · '+run.entries.length+' row stored'
 el('#ackResult').textContent=ok?'Matched · v2':conflict?'Wrong version · v1':'Unconfirmed'
 el('#ackSource').textContent=run.lookups+' source check'+(run.lookups===1?'':'s')+' · '+(ok?'Reconciled':conflict?'Review needed':'On hold')
 el('#ackMessage').textContent=ok?
   (run.repeated?'Repeated “yes” ignored. ':'')+'The original v2 request matches. One review recorded, no second save.':
   conflict?(run.repeated?'Repeated “yes” ignored. ':'')+'The returned row refers to v1. Leave the request on hold for a reviewer.':
   run.mode==='offline'?'No source response. Keep the request unconfirmed and check again when the source is available.':
   'The caller heard no confirmation. Read the source before taking another action.'
 for(const b of ackCtl()){
  b.hidden=b.id==='againAck'?(!ok&&!conflict):(ok||conflict)
  b.disabled=false
 }
}
async function beginAck(){
 resetEvidence()
 const run=ackRun={task:'RX-'+String(++seqAck).padStart(2,'0'),version:2,entries:[],mode:'unknown',writes:0,lookups:0}
 el('#drop').disabled=true
 run.call=session(null,reason=>{
  run.writes++;run.entries.push(Object.freeze({task:run.task,version:run.version,reason}))
  throw Object.assign(new Error('Acknowledgment lost'),{review:'UNKNOWN'})
 },undefined,null,reason=>receiptStatus(run,reason))
 run.say=voicePrompt=>run.call.receive({type:'prompt',last:true,voicePrompt})
 await run.call.receive({type:'setup'})
 await run.say('New shipment')
 await run.call.receive({type:'interrupt'})
 await run.say('Yes')
 await run.say('Same boxes')
 await run.say('Yes')
 if(ackRun!==run)return
 if(run.entries.length!==1||run.entries[0].reason!=='SAME'||run.call.status()!=='UNCONFIRMED')throw Error('Could not reproduce this exercise')
 showAck(run)
}
el('#drop').onclick=beginAck
for(const b of ackCtl())b.onclick=async()=>{
 const run=ackRun
 if(!run||b.disabled)return
 for(const button of ackCtl())button.disabled=true
 if(b.id!=='againAck')run.mode=({lookup:'read',waitAck:'offline',diffAck:'wrong'})[b.id]
 else run.repeated=true
 await run.say('Yes')
 if(ackRun!==run)return
 showAck(run)
 if(b.hidden)el('#againAck').focus({preventScroll:true})
}
