import {DatabaseSync} from 'node:sqlite'
import {session} from './dialog.mjs'
// Training only. The host supplies trusted order context before a call starts.
export function reviewDesk(file){
 const db=new DatabaseSync(file)
 db.exec("PRAGMA busy_timeout=1500; CREATE TABLE IF NOT EXISTS reviews(tenant TEXT, po TEXT, rev INTEGER, reason TEXT CHECK(reason IN ('SAME','NEW')), PRIMARY KEY(tenant,po,rev)) STRICT")
 const put=db.prepare('INSERT OR IGNORE INTO reviews VALUES(?,?,?,?)')
 const get=db.prepare('SELECT reason FROM reviews WHERE tenant=? AND po=? AND rev=?')
 return {close:()=>db.close(),count:()=>db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n,
 call({tenant,po,rev},now,lose=false){
  if(![tenant,po].every(x=>typeof x==='string'&&/^[A-Z0-9-]{1,40}$/.test(x))||!Number.isSafeInteger(rev)||rev<1)throw Error('Invalid order scope')
  const key=[tenant,po,rev]
  const lookup=r=>{const row=get.get(...key);return !row?'ABSENT':row.reason===r?'MATCH':'CONFLICT'}
  const call=session(null,r=>{
   const inserted=put.run(...key,r).changes
   if(!inserted&&lookup(r)==='MATCH')throw Object.assign(Error('Already saved'),{review:'EXISTING'})
   if(!inserted||lose)throw Object.assign(Error('Check existing review'),{review:lookup(r)==='CONFLICT'?'CONFLICT':'UNKNOWN'})
  },now,null,lookup)
  return call
 }}
}
