// Build only the isolated static preview. Never launch the production Next app.
const {spawnSync}=require('node:child_process')
if(process.argv.length!==4 || process.argv[2]!=='--build') throw Error('Use --build <new-directory>')
const result=spawnSync(process.execPath,[require.resolve('./affiliate-static.mjs'),process.argv[3]],{
  stdio:'inherit',env:{PATH:process.env.PATH,NODE_PATH:process.env.NODE_PATH}
})
process.exitCode=result.status??1
