// Local synthetic worklist. No identifiers from Twilio, caller data or free text.
import {lstatSync} from 'node:fs'
import {checkStore} from './coverage.mjs'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
export const defaultFile=()=>process.env.TRAINING_DB || 'second-count.sqlite'
export function openQueue(path=defaultFile()){
 const existing=path!==':memory:'&&lstatSync(path,{throwIfNoEntry:false})
 if(existing&&!existing.isFile())throw Error('Expected a local worklist')
 const db=new DatabaseSync(path)
 try{
 db.exec('PRAGMA busy_timeout=1500; PRAGMA trusted_schema=OFF')
 if(existing)checkStore(db)
 else db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS retry_window (
 marker TEXT PRIMARY KEY, until_ms INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, reason TEXT CHECK(reason IN ('NEW','SAME'))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS tasks (
 id TEXT PRIMARY KEY, reason TEXT NOT NULL CHECK(reason IN ('NEW','SAME')),
 reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1))
 ) STRICT;
 PRAGMA user_version=1902;
 COMMIT;`)
 const purge=db.prepare('DELETE FROM retry_window WHERE until_ms<=?')
 const claim=db.prepare('INSERT OR IGNORE INTO retry_window(marker,until_ms) VALUES (?,?)')
 const seen=db.prepare('SELECT 1 FROM retry_window WHERE marker=? AND until_ms>?')
 const validate=tag=>{if(typeof tag!=='string'||!/^[a-f0-9]{64}$/.test(tag))throw Error('invalid replay marker')}
 purge.run(Date.now())

 const find=db.prepare('SELECT t.reason, s.reason AS intended FROM tasks t LEFT JOIN sessions s ON t.id=s.id WHERE t.id=?')
 const insert=db.prepare('INSERT INTO tasks(id,reason) VALUES (?,?) ON CONFLICT(id) DO NOTHING')
 const review=db.prepare('UPDATE tasks SET reviewed=1 WHERE id=? AND reviewed=0 AND EXISTS (SELECT 1 FROM sessions s WHERE s.id=tasks.id AND s.reason=tasks.reason)')
 const reserve=db.prepare('INSERT INTO sessions(id) VALUES (?)')
 const intend=db.prepare('UPDATE sessions SET reason=? WHERE id=? AND reason IS NULL')
 const discard=db.prepare('DELETE FROM sessions WHERE id=? AND reason IS NULL')
 const rows=db.prepare(`SELECT id,reason,76 AS distinctBoxes,CASE reason WHEN 'NEW' THEN 'REQUEST_SERIALS' ELSE 'RECONCILE_OVERLAP' END AS nextStep,CASE reviewed WHEN 1 THEN 'REVIEWED' ELSE 'PENDING' END AS state FROM tasks ORDER BY rowid`)
 const cleanup=setInterval(()=>{try{purge.run(Date.now())}catch{}},60000)
 cleanup.unref()
 return {
  seenCall(tag){validate(tag);return Boolean(seen.get(tag,Date.now()))},
  claimCall(tag,id){
   validate(tag)
   const now=Date.now()
   purge.run(now)
   if(id===undefined)return claim.run(tag,now+600000).changes===1
   if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id))throw Error('invalid task')
   db.exec('BEGIN IMMEDIATE')
   try{
    const ok=claim.run(tag,now+600000).changes===1
    if(ok){
     if(find.get(id))throw Error('Task already exists')
     reserve.run(id)
    }
    db.exec('COMMIT')
    return ok
   }catch(e){db.exec('ROLLBACK');throw e}
  },
  discardOpen(id){discard.run(id)},
  noteIntent(id,reason){
   if(!['NEW','SAME'].includes(reason)||intend.run(reason,id).changes!==1)throw Error('Intent unavailable')
  },
  receipt(id,reason){
   const row=find.get(id)
   return !row?'ABSENT':row.reason===reason&&row.intended===reason?'MATCH':'CONFLICT'
  },
  record(id,reason){
   if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||!['NEW','SAME'].includes(reason))throw Error('invalid training task')
   if(!insert.run(id,reason).changes&&find.get(id)?.reason!==reason)throw Error('case already recorded differently')
  },
  list:()=>rows.all(),
  markReviewed:id=>review.run(id).changes===1,
  close:()=>{clearInterval(cleanup);db.close()}
 }
 }catch(error){db.close();throw error}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {inspect}=await import('./coverage.mjs')
 const emit=()=>{
  const s=inspect(defaultFile())
  console.log('Session exceptions (check before reviewing)')
  console.table(s.exceptions)
  console.log('Training tasks with matching sessions only')
  const withheld=new Set(s.exceptions.map(t=>t.id))
  console.table(s.tasks.filter(t=>!withheld.has(t.id)).map(t=>({id:t.id,reason:t.reason,distinctBoxes:76,nextStep:t.reason==='NEW'?'REQUEST_SERIALS':'RECONCILE_OVERLAP',state:t.reviewed?'REVIEWED':'PENDING'})))
  if(s.exceptions.length)process.exitCode=2
 }
 if(process.argv[2]==='list'){emit()}else{
 inspect(defaultFile())
 const q=openQueue()
 try{
  if(process.argv[2]==='review'&&process.argv[3]){
   if(!q.markReviewed(process.argv[3]))throw Error('No pending task with that ID.')
  }else if(process.argv[2]!=='list')throw Error('Usage: node queue.mjs list | review <task-id>')
  emit()
 }finally{q.close()}
 }
}
