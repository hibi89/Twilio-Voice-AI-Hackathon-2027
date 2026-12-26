// Optional local experiment. Use a separate store from the warehouse worklist.
export function seating(caseId,count){
 if(!/^hall[A-Z]-[0-9]{2}$/.test(caseId)||!Number.isSafeInteger(count)||count<0||count>100)throw Error('seat scope')
 const choice='Were these the same seats or additional seats?'
 return Object.freeze({
  interpret:t=>/^(the )?(same seats|duplicate bookings)$/.test(t)?'SAME':/^(additional seats|new seats)$/.test(t)?'NEW':null,
  missing:choice,expired:'That question expired. '+choice,
  question:r=>(r==='SAME'?'Duplicate reservations. ':'Additional seats. ')+count+' distinct seats. Save for review?',
  saved:r=>r==='SAME'?'Check the duplicate reservations.':'Request the seat numbers.',
  receipt:r=>({caseId,count,action:r==='SAME'?'RECONCILE_BOOKINGS':'REQUEST_SEAT_IDS'})
 })
}
