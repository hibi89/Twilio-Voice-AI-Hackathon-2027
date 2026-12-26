import {reviewDesk} from './desk.mjs'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const dir=mkdtempSync(join(tmpdir(),'second-lab-')),path=join(dir,'sim.sqlite')
let db=reviewDesk(path),time=0
const rows=[]
const open=async(scope,loss=false)=>{
 const s=db.call(scope,()=>time,loss);await s.receive({type:'setup'})
 return Object.assign(s,{ask:voicePrompt=>s.receive({type:'prompt',last:true,voicePrompt})})
}
for(let i=0;i<24;i++){
 const scope={tenant:'T1',po:'PO-'+i,rev:1},before=db.count()
 const first=i%2?'same boxes':'new shipment',second=i%2?'new shipment':'same boxes'
 const s=await open(scope,true)
 await s.ask(first);await s.receive({type:'interrupt'});await s.ask('yes')
 assert.equal(db.count(),before)
 await s.ask(first);time+=30000;await s.ask('yes');assert.equal(db.count(),before)
 await s.ask(second);await s.ask('yes');assert.equal(s.status(),'UNCONFIRMED');s.close()
 db.close();db=reviewDesk(path)
 const t=await open(scope)
 await t.ask('yes');assert.equal(t.receipt(),null)
 await t.ask(second);const restored=await t.ask('yes')
 assert.match(restored.token,/No new request/);assert.equal(t.receipt().reason,i%2?'NEW':'SAME')
 const u=await open(scope);await u.ask(first);const conflict=await u.ask('yes')
 assert.match(conflict.token,/different correction/);assert.equal(u.receipt(),null);assert.equal(db.count(),before+1)
 for(const ctx of [{...scope,rev:2},{...scope,tenant:'T2'}]){
  const c=await open(ctx);await c.ask(first);await c.ask('yes');assert.equal(c.status(),'HELD')
 }
 assert.equal(db.count(),before+3)
 rows.push({scope,restored:restored.token,conflict:conflict.token,delta:db.count()-before})
}
db.close();unlinkSync(path);rmdirSync(dir)
writeFileSync('callback.json',JSON.stringify(rows,null,2))
console.log('24 restart cases passed')
