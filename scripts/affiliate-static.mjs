import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import target from './affiliate-target.cjs'

export async function buildPreview(){
  const require=createRequire(import.meta.url)
  const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  const root=resolve('nextjs')
  const result=await require('esbuild').build({absWorkingDir:root,stdin:{resolveDir:root,contents:"if(window.wf27Anon) require('../scripts/affiliate-shell.jsx')"},
    nodePaths:[root+'/node_modules'],alias:{'@':root},bundle:true,write:false,minify:true,jsx:'automatic',
    define:{'process.env':JSON.stringify({NODE_ENV:'production',NEXT_PUBLIC_AFFILIATE_ENABLED:'true',
      NEXT_PUBLIC_AFFILIATE_REHEARSAL:'true',NEXT_PUBLIC_AFFILIATE_PILOT_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:target.origin}),
      'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'window.wf27Anon'},
    plugins:[{name:'shell',setup(b){
      b.onResolve({filter:/^(next\/(navigation|link)|@\/contexts\/AuthContext)$/},a=>({path:a.path,namespace:'shell'}))
      b.onLoad({filter:/.*/,namespace:'shell'},()=>({contents:`export const useAuth=()=>window.wf27User
        export const useRouter=()=>({replace:()=>location.reload()})
        export default function Link({children}){return children}`}))
    }}]})
  const css=await createRequire(root+'/package.json')('postcss')([createRequire(root+'/package.json')('@tailwindcss/postcss')({base:root})])
    .process(readFileSync(root+'/app/globals.css','utf8'),{from:root+'/app/globals.css'})
  const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; form-action 'none'; base-uri 'none'; connect-src "+target.origin
  return {'index.html':`<!doctype html><meta charset=utf-8><meta name=wf27 content="${sha}"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href="/app.css"><main>WF27</main><script src="/app.js"></script>`,
    'app.js':result.outputFiles[0].text,'app.css':css.css,'vercel.json':JSON.stringify({framework:null,buildCommand:null,installCommand:null,headers:[{source:'/(.*)',headers:[{key:'Content-Security-Policy',value:policy+"; frame-ancestors 'none'"}]}]})}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  if(execFileSync('git',['status','--porcelain']).length) throw Error('Clean commit required')
  const files=await buildPreview()
  mkdirSync(process.argv[2],{mode:0o700})
  for(const [name,body] of Object.entries(files)) writeFileSync(resolve(process.argv[2],name),body,{flag:'wx'})
}
