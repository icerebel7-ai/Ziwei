const SIGNATURE_TOLERANCE_SECONDS = 5 * 60

function decodeBase64(value: string): ArrayBuffer {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)).buffer as ArrayBuffer
}

export async function verifyDodoSignature(
  rawBody: string,
  webhookId: string,
  timestamp: string,
  signatureHeader: string,
  secret: string,
  nowSeconds = Date.now() / 1000,
): Promise<boolean> {
  const timestampNumber = Number(timestamp)
  if (!Number.isFinite(timestampNumber)) return false
  if (Math.abs(nowSeconds - timestampNumber) > SIGNATURE_TOLERANCE_SECONDS) return false

  try {
    const encodedSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret
    const key = await crypto.subtle.importKey(
      'raw',
      decodeBase64(encodedSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const message = new TextEncoder().encode(`${webhookId}.${timestamp}.${rawBody}`)
    const signatures = signatureHeader.split(' ')
      .map((part) => part.split(',').at(-1))
      .filter((part): part is string => Boolean(part))

    for (const signature of signatures) {
      try {
        if (await crypto.subtle.verify('HMAC', key, decodeBase64(signature), message)) return true
      } catch { /* Check the next signature supplied during key rotation. */ }
    }
  } catch {
    return false
  }
  return false
}
