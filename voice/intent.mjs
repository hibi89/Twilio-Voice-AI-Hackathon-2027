// Nearest training utterance in a small TF-IDF space. No network or transcripts.
const examples={
 SAME:['the same boxes','already counted','already listed on the first manifest','these serials were scanned twice',
 'our driver scanned them twice','those numbers are duplicates','duplicate serial numbers','it was a repeat scan',
 'we counted these earlier','a copy of the original shipment','replacements for the first batch','the first load again'],
 NEW:['a new shipment','additional boxes','extra units on another truck','another truck brought more boxes',
 'a separate shipment is coming','second delivery just arrived','a different batch with separate serials',
 'a fresh load arrived','an additional delivery','more cartons on the way','another batch arrived','extra pallets arrived today']
}
const words=s=>[...new Set(s.toLowerCase().match(/[a-z]+/g)||[])].filter(w=>!/^(a|an|and|the|i|me|we|them|they|for|is|are|was|of|in|it|our|those|with|these|you|were|on|to|just|my|has|have|this|from|so|that|there)$/.test(w))
const corpus=Object.entries(examples).flatMap(([label,list])=>list.map(s=>({label,tokens:words(s)})))
const df=new Map()
for(const row of corpus)for(const w of row.tokens)df.set(w,(df.get(w)||0)+1)
function vector(tokens){
 const weights=tokens.map(w=>Math.log((1+corpus.length)/(1+(df.get(w)||0)))+1)
 const size=Math.hypot(...weights)
 return new Map(tokens.map((w,i)=>[w,weights[i]/size]))
}
for(const row of corpus)row.v=vector(row.tokens)
export const uncertain=t=>/\b(doubt|doubtful|suppose|supposing|uncertain|uncertainty|think|believe|could|may|would|should|likely|leaning|presume|apparently|or|maybe|possibly|might|either|probably|unless|if|unsure|guess|unclear|unknown|perhaps|confused|without|not|never|no|none|neither|cannot|(?:have|had|has|were|would|should|must|need|wo|does|ai)n['’]?t|don['’]?t|isn['’]?t|wasn['’]?t|aren['’]?t|didn['’]?t|can['’]?t|couldn['’]?t|pay|payment|refund|transfer|approve|release|delete|ignore)\b/i.test(t)
export const mixed=t=>/\b(same|already|duplicate[s]?|twice|replacements?|repeat)\b/i.test(t)&&/\b(new|more|extra|another|fresh|additional|second|separate)\b/i.test(t)
export function predict(text){
 if(text.length>200||mixed(text)||uncertain(text)||text.includes('?'))return 'UNKNOWN'
 const q=vector(words(text)), scores={SAME:0,NEW:0}
 for(const {label,v} of corpus){
  let overlap=0,dot=0
  for(const [w,weight] of q)if(v.has(w)){overlap++;dot+=weight*v.get(w)}
  if(overlap>=2)scores[label]=Math.max(scores[label],dot)
 }
 if(Math.max(...Object.values(scores))<0.47||Math.abs(scores.SAME-scores.NEW)<0.19)return 'UNKNOWN'
 const label=scores.SAME>scores.NEW?'SAME':'NEW'
 const anchors=label==='SAME'?/\b(same|already|duplicate[s]?|twice|replacements?|repeat|counted|copy|again)\b/i:/\b(new|more|extra|another|fresh|additional|second|separate)\b/i
 return anchors.test(text)?label:'UNKNOWN'
}
