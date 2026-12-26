// Read-only, local worklist. Never infer that a caller heard a response.
import {DatabaseSync} from 'node:sqlite'
import {lstatSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const validID=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)
const validReason=x=>x==='NEW'||x==='SAME'
export function checkStore(db){
 if(db.prepare('PRAGMA user_version').get().user_version!==1902)throw Error('Unknown journal generation')
 for(const name of ['tasks','sessions','retry_window']){
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name))throw Error('Worklist coverage unavailable')
 }
}
export function coverage(db){
 checkStore(db)
 const seen=new Set()
 const work=db.prepare(`SELECT id, reason, reviewed FROM tasks`).all()
 const result=[]
 for(const row of work){
  if(!validID(row.id)||!validReason(row.reason)||![0,1].includes(row.reviewed)||seen.has(row.id))throw Error('Invalid worklist')
  seen.add(row.id)
 }
 const calls=new Set(),byId=new Map(work.map(t=>[t.id,t]))
 for(const s of db.prepare('SELECT id, reason FROM sessions').all()){
  if(!validID(s.id)||calls.has(s.id)||!(s.reason===null||validReason(s.reason)))throw Error('Invalid session')
  calls.add(s.id)
  const t=byId.get(s.id)
  const state=s.reason===null?(t?'CONFLICT':'OPEN_OR_INTERRUPTED'):!t?'MISSING_TASK':t.reason!==s.reason?'CONFLICT':'MATCH'
  if(state!=='MATCH')result.push({id:s.id,expected:s.reason,recorded:t?.reason??null,state})
 }
 // A reportable task must have a matching reservation in BOTH directions.
 for(const t of work)if(!calls.has(t.id))result.push({id:t.id,expected:null,recorded:t.reason,state:'UNBOUND_TASK'})
 return {tasks:work,exceptions:result}
}
export function inspect(file){
 if(!lstatSync(file).isFile())throw Error('Worklist not found')
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000; BEGIN')
  return coverage(db)
 }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const {exceptions}=inspect(process.env.TRAINING_DB||'second-count.sqlite')
  console.log('Local session exceptions only. Open may mean a call is still active. No automatic retry.')
  console.table(exceptions)
  if(exceptions.length)process.exitCode=2
 }catch{console.error('Coverage unavailable. Do not assume zero exceptions.');process.exitCode=1}
}
