// Local website connected only to the explicitly authorized staging project.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawn } = require('node:child_process')
const config = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
if (config.project_ref !== 'nxugldclbeeuhkwoyewg' || config.url !== 'https://nxugldclbeeuhkwoyewg.supabase.co') {
  throw new Error('Refusing to run: expected the isolated staging project')
}
const args = process.argv.includes('--build') ? ['run', 'build']
  : process.argv.includes('--production') ? ['run', 'start', '--', '--port', '3110']
  : ['run', 'dev', '--', '--port', '3110']
const child = spawn('npm', args, {
  cwd: path.join(__dirname, '../nextjs'), stdio: 'inherit',
  env: { ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: config.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: config.anon,
    NEXT_PUBLIC_AFFILIATE_ENABLED: 'true',
    NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS || '/etc/ssl/cert.pem',
  },
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', code => process.exit(code ?? 1))
