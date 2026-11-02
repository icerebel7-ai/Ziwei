// Creates or verifies only the isolated simulation receipt bucket.
const fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
async function main() {
 const c = JSON.parse(fs.readFileSync(os.homedir() + '/.config/ziwei/staging.json'))
 assert.equal(c.project_ref, 'nxugldclbeeuhkwoyewg'); assert.equal(c.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
 const storage = createClient(c.url, c.service_role).storage, name = 'affiliate-simulation-receipts'
 let { data, error } = await storage.getBucket(name)
 if (error && /not found/i.test(error.message)) {
  const created = await storage.createBucket(name, { public: false, fileSizeLimit: 5242880, allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] })
  if (created.error) throw created.error
  ;({ data, error } = await storage.getBucket(name))
 }
 if (error) throw error
 assert.equal(data.public, false); assert.equal(Number(data.file_size_limit), 5242880)
 assert.deepEqual([...data.allowed_mime_types].sort(), ['application/pdf', 'image/jpeg', 'image/png'].sort())
 console.log('Private staging receipt bucket verified')
}
main().catch(error => { console.error(error.message); process.exit(1) })
