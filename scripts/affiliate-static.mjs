import {projectConfig} from '../project.config.ts'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import target from './affiliate-target.cjs'

export function manifest(files){
  const hash=body=>createHash('sha256').update(body).digest('hex')
  const entries=Object.keys(files).sort().map(name=>({name,size:Buffer.byteLength(files[name]),sha256:hash(files[name])}))
  return {entries,digest:hash(JSON.stringify(entries))}
}

export async function buildPreview(){
  const require=createRequire(import.meta.url)
  const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  const root=resolve('nextjs')
  const result=await require('esbuild').build({absWorkingDir:root,stdin:{resolveDir:root,contents:"if(window.wf27Publishable) require('../scripts/affiliate-shell.jsx')"},
    nodePaths:[root+'/node_modules'],alias:{'@':root},bundle:true,write:false,minify:true,jsx:'automatic',
    define:{WF27_PLANS:JSON.stringify(projectConfig.payment.plans.map(({id,price,credits})=>({id,price,credits}))),
      WF27_COST:String(projectConfig.credits.perDivination),'process.env':JSON.stringify({NODE_ENV:'production',NEXT_PUBLIC_AFFILIATE_ENABLED:'true',
      NEXT_PUBLIC_AFFILIATE_REHEARSAL:'true',NEXT_PUBLIC_AFFILIATE_PILOT_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:target.origin}),
      'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'window.wf27Publishable'},
    plugins:[{name:'shell',setup(b){
      b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:resolve('scripts/affiliate-browser.mjs')}))
      b.onResolve({filter:/^(next\/(navigation|link)|@\/contexts\/AuthContext)$/},a=>({path:a.path,namespace:'shell'}))
      b.onLoad({filter:/.*/,namespace:'shell'},()=>({contents:`export const useAuth=()=>window.wf27User
        const router={replace:()=>location.reload()}
        export const useRouter=()=>router
        export default function Link({children}){return children}`}))
    }}]})
  const css=await require('./compile-ui-css.cjs')(root)
  const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; form-action 'none'; base-uri 'none'; connect-src "+target.origin
  return {'index.html':`<!doctype html><meta charset=utf-8><meta name=wf27 content="${sha}"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href="/app.css"><main>WF27</main><script src="/app.js"></script>`,
    'app.js':result.outputFiles[0].text,'app.css':css,'vercel.json':JSON.stringify({framework:null,buildCommand:null,installCommand:null,headers:[{source:'/(.*)',headers:[{key:'Content-Security-Policy',value:policy+"; frame-ancestors 'none'"}]}]})}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  if(execFileSync('git',['status','--porcelain']).length) throw Error('Clean commit required')
  const files=await buildPreview()
  const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  if(!files['index.html'].includes('content="'+sha+'"')||execFileSync('git',['status','--porcelain']).length)throw Error('Build changed')
  console.log(JSON.stringify({sha,...manifest(files)}))
  mkdirSync(process.argv[2],{mode:0o700})
  for(const [name,body] of Object.entries(files)) writeFileSync(resolve(process.argv[2],name),body,{flag:'wx'})
}
