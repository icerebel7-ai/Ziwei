import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import target from './affiliate-target.cjs'
import {manifest} from './affiliate-static.mjs'

export const edges=['affiliate','affiliate-commands','affiliate-pilot-events','affiliate-pilot-events-v2','affiliate-rehearsal','affiliate-receipts','affiliate-receipts-v2']

export function buildEdge(root){
  mkdirSync(root,{mode:0o700})
  const files={}
  for(const name of [...edges,'_shared']){
    mkdirSync(join(root,name))
    const modules=name==='_shared'?['affiliate-target','auth','client','cors','response','affiliate-pilot','affiliate-receipt-upload','dodo-webhook']:['index']
    for(const module of modules){
      const path=name+'/'+module+'.ts'
      const source=readFileSync('server/supabase/functions/'+path,'utf8')
      const guard=module==='index'?'if (Deno.env.get("SUPABASE_URL") !== "'+target.origin+'") throw Error("Wrong WF27 target")\n':''
      files[path]=guard+source.replaceAll('supabase-js@2\'','supabase-js@2.106.0\'')
      writeFileSync(join(root,path),files[path],{flag:'wx'})
    }
  }
  if(import.meta.main)console.log(JSON.stringify({sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),...manifest(files)}))
  return edges
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  if(execFileSync('git',['status','--porcelain']).length)throw Error('Clean commit required')
  buildEdge(process.argv[2])
}
