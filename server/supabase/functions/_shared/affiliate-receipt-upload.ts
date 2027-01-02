import type { createServiceClient } from './client.ts'

export async function uploadReceipt(
  storage: ReturnType<typeof createServiceClient>['storage'],
  bucket: string,
  key: string,
  bytes: Uint8Array<ArrayBuffer>,
  mime: string,
): Promise<boolean> {
  const { error } = await storage.from(bucket).upload(key, bytes, { contentType: mime, upsert: false, cacheControl: '0' })
  // A duplicate key still requires callers to verify the stored bytes.
  return !error || String((error as { statusCode?: string }).statusCode) === '409'
}
