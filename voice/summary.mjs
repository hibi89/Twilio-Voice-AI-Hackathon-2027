// Standalone, local, synthetic SQLite worklist only. No server, audio, or task IDs.
import {coverage} from './coverage.mjs'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {lstatSync} from 'node:fs'
const fields=['schema','samePending','sameReviewed','newPending','newReviewed']
const counts=fields.slice(1)
const positive=n=>Number.isSafeInteger(n)&&n>=0&&n<=Math.floor(Number.MAX_SAFE_INTEGER/4)
function parse(x){
 if(!x||Object.getPrototypeOf(x)!==Object.prototype||Object.keys(x).length!==fields.length||
    !fields.every(k=>Object.hasOwn(x,k))||x.schema!=='second-count.reviews.v1'||!counts.every(k=>positive(x[k])))
  throw Error('Invalid review summary')
 return Object.freeze(Object.fromEntries(fields.map(k=>[k,x[k]])))
}
export function readSummary(file){
 if(typeof file!=='string'||!file||!lstatSync(file).isFile())throw Error('Expected an existing training worklist')
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000; BEGIN')
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='tasks' AND type='table'").get())throw Error('Missing worklist')
  if(coverage(db).exceptions.length)throw Error("Review coverage incomplete")
  const totals=db.prepare(`SELECT
   COUNT(*) AS n,
   COUNT(*) FILTER(WHERE reason='SAME' AND reviewed=0) AS samePending,
   COUNT(*) FILTER(WHERE reason='SAME' AND reviewed=1) AS sameReviewed,
   COUNT(*) FILTER(WHERE reason='NEW' AND reviewed=0) AS newPending,
   COUNT(*) FILTER(WHERE reason='NEW' AND reviewed=1) AS newReviewed
   FROM tasks`).get()
  const {n,...data}=totals
  const report=parse({schema:'second-count.reviews.v1',...data})
  if(!positive(n)||counts.reduce((acc,k)=>acc+report[k],0)!==n)throw Error('Unexpected record type')
  return report
 }finally{db.close()}
}
// Each instance belongs to one host-selected append/review-only worklist epoch.
// Never use incoming IDs for routing. Replacement or pruning requires a new epoch.
export function reviewView(binding){
 if(!binding||typeof binding!=='object')throw Error('Missing local binding')
 let state=null
 return Object.freeze({
  receive(connection,payload){
   if(connection!==binding)return 'NOT_BOUND'
   let next
   try{next=parse(structuredClone(payload))}catch{return 'INVALID'}
   if(state){
    if(counts.every(k=>next[k]===state[k]))return 'UNCHANGED'
    for(const k of ['new','same']){
     const r=k+'Reviewed',p=k+'Pending'
     if(next[r]<state[r]||next[r]+next[p]<state[r]+state[p])return 'RECHECK_SOURCE'
    }
   }
   state=next
   return 'UPDATED'
  },
  current:()=>state&&{...state}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==2)throw Error()
  const data=readSummary(process.env.TRAINING_DB||'second-count.sqlite')
  console.log(JSON.stringify(data))
 }catch{
  console.error('No verified local review summary. Check the training worklist.')
  process.exitCode=1
 }
}
