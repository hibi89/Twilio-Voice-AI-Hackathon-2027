import {DatabaseSync} from 'node:sqlite'
import {lstatSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {coverage} from './coverage.mjs'
export function capture(file){
 if(!lstatSync(file).isFile())throw Error('Unavailable')
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000; BEGIN')
  const {tasks,exceptions}=coverage(db)
  const sessions=new Set(db.prepare('SELECT id FROM sessions').all().map(s=>s.id))
  const counts={pending:0,reviewed:0,missing:0,conflict:0,open:0,unbound:0}
  const excluded=new Set()
  for(const row of exceptions){
   if(row.state==='UNBOUND_TASK')continue
   const key={MISSING_TASK:'missing',CONFLICT:'conflict',OPEN_OR_INTERRUPTED:'open'}[row.state]
   if(!key||excluded.has(row.id))throw Error('Invalid session')
   counts[key]++
   excluded.add(row.id)
  }
  for(const t of tasks){
   if(!sessions.has(t.id))counts.unbound++
   else if(!excluded.has(t.id))counts[t.reviewed?'reviewed':'pending']++
  }
  if(counts.pending+counts.reviewed+counts.unbound+counts.conflict!==tasks.length||
     counts.pending+counts.reviewed+exceptions.length-counts.unbound!==sessions.size)throw Error('Mismatched snapshot')
  return Object.freeze(counts)
 }finally{db.close()}
}
export function render(payload){
 const data=JSON.stringify(payload).replaceAll('<','\\u003c')
 return readFileSync(new URL('monitor.html',import.meta.url),'utf8').replace('@@REPORT@@',()=>data)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const at=new Date().toISOString()
 let data=null
 try{data=capture(process.env.TRAINING_DB||'second-count.sqlite')}catch{}
 const name='Review-'+at.replace(/[:.]/g,'-')+'.html'
 try{
  writeFileSync(name,render({at,data}),{flag:'wx',mode:0o600})
  console.log(name)
  if(!data){console.error('No readable snapshot. Check the source.');process.exitCode=1}
  else if(data.missing+data.open+data.conflict+data.unbound)process.exitCode=2
 }catch{console.error('No new report created. Do not rely on a previous report.');process.exitCode=1}
}
