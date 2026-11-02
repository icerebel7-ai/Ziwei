// Check the actual server-rendered forms, before any client JavaScript runs.
const assert = require('node:assert/strict')
async function run() {
  for (const mode of ['login', 'register']) {
    const response = await fetch(`http://localhost:3110/auth?mode=${mode}`)
    assert.equal(response.status, 200)
    const html = await response.text()
    const forms = html.match(/<form\b[^>]*>/g) || []
    if (!forms.length) {
      // Production's Suspense shell may defer the entire form to the client.
      assert.doesNotMatch(html, /<input\b[^>]*name="password"/i)
      console.log(`ok - ${mode} server shell has no native credential form`)
      continue
    }
    for (const form of forms) assert.match(form, /method="post"/i, 'Native fallback must never put credentials in the URL')
    const submits = (html.match(/<button\b[^>]*>/g) || []).filter(tag => /type="submit"/.test(tag))
    assert.ok(submits.length > 0)
    for (const submit of submits) assert.match(submit, /\bdisabled(?:=|\s|>)/, 'Auth submission remains disabled until hydration')
    console.log(`ok - ${mode} SSR credentials use POST and wait for client readiness`)
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
