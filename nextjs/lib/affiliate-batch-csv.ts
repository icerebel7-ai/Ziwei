import type { AffiliateBatchDetail } from '@/types/affiliate'

const integer = /^-?(?:0|[1-9][0-9]*)$/
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function exactMinor(value: string): bigint {
  if (typeof value !== 'string' || !integer.test(value)) throw new Error('Invalid exact minor amount')
  return BigInt(value)
}

export function formatExactMinor(value: string, currency: string): string {
  const amount = exactMinor(value)
  const digits = new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  const text = (amount < BigInt(0) ? -amount : amount).toString().padStart(digits + 1, '0')
  const major = (digits ? text.slice(0, -digits) : text).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const fraction = digits ? '.' + text.slice(-digits) : ''
  return (amount < BigInt(0) ? '-' : '') + currency + ' ' + major + fraction
}

function quoted(value: string) { return '"' + value.replaceAll('"', '""') + '"' }
function textCell(value: unknown): string {
  const text = String(value ?? '')
  // Spreadsheet applications may trim leading spaces before recognizing formulas.
  return quoted(/^[\t\r\n]|^[\u0000-\u0020\s]*[=+\-@]/.test(text) ? "'" + text : text)
}
function numericCell(value: string) { exactMinor(value); return quoted(value) }

export function batchCsvFilename(batchId: string): string {
  if (!uuid.test(batchId)) throw new Error('Invalid batch ID')
  return 'affiliate-batch-' + batchId.toLowerCase() + '-simulation.csv'
}

export function buildAffiliateBatchCsv(detail: AffiliateBatchDetail): string {
  if (detail.batch.simulation !== true) throw new Error('Only simulated batch exports are enabled')
  if (!detail.composition_complete || !detail.items.length) throw new Error('Batch composition is incomplete')
  const total = detail.items.reduce((sum, item) => {
    if (item.currency !== detail.batch.currency) throw new Error('Batch currencies do not match')
    return sum + exactMinor(item.delta_minor)
  }, BigInt(0))
  if (total !== exactMinor(detail.batch.amount_minor)) throw new Error('Batch amount does not match its composition')
  const columns = ['batch_id', 'batch_status', 'simulation', 'batch_currency', 'batch_amount_minor',
    'receipt_reference', 'batch_created_at', 'partner_id', 'ledger_id', 'commission_id', 'payment_id', 'kind', 'currency', 'delta_minor', 'rule_snapshot_json']
  const lines = [columns.map(textCell).join(',')]
  for (const item of detail.items) {
    lines.push([
      textCell(detail.batch.id), textCell(detail.batch.status), textCell(detail.batch.simulation ? 'true' : 'false'),
      textCell(detail.batch.currency), numericCell(detail.batch.amount_minor), textCell(detail.batch.receipt_reference), textCell(detail.batch.created_at), textCell(detail.batch.partner_id),
      textCell(item.ledger_id), textCell(item.commission_id), textCell(item.payment_id), textCell(item.kind),
      textCell(item.currency), numericCell(item.delta_minor), textCell(JSON.stringify(item.rule_snapshot)),
    ].join(','))
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
