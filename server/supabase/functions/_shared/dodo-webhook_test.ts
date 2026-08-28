import { verifyDodoSignature } from './dodo-webhook.ts'

const encoder = new TextEncoder()
const secretBytes = encoder.encode('dodo-webhook-test-secret')
const secret = `whsec_${btoa(String.fromCharCode(...secretBytes))}`
const webhookId = 'msg_test_123'
const timestamp = '1800000000'
const body = JSON.stringify({ type: 'payment.succeeded', data: { payment_id: 'pay_123' } })

async function signatureFor(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`${webhookId}.${timestamp}.${payload}`))
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(signature)))}`
}

Deno.test('accepts a valid Standard Webhooks signature', async () => {
  const signature = await signatureFor(body)
  if (!await verifyDodoSignature(body, webhookId, timestamp, signature, secret, Number(timestamp))) {
    throw new Error('Expected signature to be valid')
  }
})

Deno.test('rejects a signature when the body is changed', async () => {
  const signature = await signatureFor(body)
  if (await verifyDodoSignature(`${body} `, webhookId, timestamp, signature, secret, Number(timestamp))) {
    throw new Error('Expected tampered body to be rejected')
  }
})

Deno.test('rejects an expired webhook timestamp', async () => {
  const signature = await signatureFor(body)
  if (await verifyDodoSignature(body, webhookId, timestamp, signature, secret, Number(timestamp) + 301)) {
    throw new Error('Expected expired webhook to be rejected')
  }
})

Deno.test('rejects malformed secrets and signatures', async () => {
  if (await verifyDodoSignature(body, webhookId, timestamp, 'v1,not-base64', 'not-base64', Number(timestamp))) {
    throw new Error('Expected malformed credentials to be rejected')
  }
})
