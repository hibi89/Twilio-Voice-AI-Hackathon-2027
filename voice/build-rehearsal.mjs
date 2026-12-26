import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const engine=read('intent.mjs')+'\n'+read('dialog.mjs').split('export async function classify')[0].replace("import {predict,uncertain,mixed} from './intent.mjs'","")
if(engine.includes('import ')||engine.includes('fetch(')||engine.includes('</script'))throw Error('Check browser engine boundary')
const html=read('rehearsal.html').replace('/*STYLE*/',()=>read('scene.css')).replace('/*INTERACTIONS*/',()=>read('rehearsal.js')).replace('/*ENGINE*/',()=>engine).replace('<!--LICENSE-->',()=>'<!--'+read('LICENSE')+'-->')
writeFileSync(process.argv[2]||new URL('Second-Count.html',import.meta.url),html)

