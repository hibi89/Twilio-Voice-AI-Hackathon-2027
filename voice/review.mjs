// Synchronous SQLite only. The relay owns the opaque ID, never a caller.
export function recordReview(queue,id,reason){
 // An acknowledgement alone cannot confirm a complete session/task pair.
 try {queue.record(id,reason)}catch{}
 let state
 try {state=queue.receipt(id,reason)}catch{}
 if(state==='MATCH')return
 const error=new Error('local review unconfirmed')
 error.review=state==='CONFLICT'?'CONFLICT':'UNKNOWN'
 throw error
}
