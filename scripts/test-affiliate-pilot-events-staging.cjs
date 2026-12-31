// Historical entry point uses the same Preview guard and interruption recovery.
const {spawnSync}=require('node:child_process')
const result=spawnSync('scripts/run-affiliate-hosted.sh',process.argv.slice(2),{stdio:'inherit'})
process.exitCode=result.status??1
