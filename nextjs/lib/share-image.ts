import QRCode from 'qrcode'
import { parseStoredDrawnCard } from '@/lib/cards-data'
import type { ShareSnapshot } from '@/api/shares'

export type ShareImageKind = 'compact' | 'full' | 'invite'
export interface ShareImageInput {
  kind: ShareImageKind
  snapshot: ShareSnapshot | null
  url: string
  locale: 'zh' | 'en'
}

// Preserve the original words; only remove Markdown presentation syntax.
export function sharePlainText(markdown: string) {
  return markdown.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/[*_`]/g, '')
    .replace(/^\s*>\s?/gm, '').replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/^\s*[-=]{3,}\s*$/gm, '').trim()
}

export function shareExcerpt(markdown: string, locale: 'zh' | 'en') {
  const paragraphs = markdown.split(/\n\s*\n/).filter(p => !/^\s*#/.test(p))
  const text = sharePlainText(paragraphs[0] || markdown).replace(/\s+/g, ' ')
  const limit = locale === 'zh' ? 120 : 260
  if (text.length <= limit) return text
  const first = text.slice(0, limit)
  const end = Math.max(first.lastIndexOf('。'), first.lastIndexOf('！'), first.lastIndexOf('. '))
  return end > limit / 2 ? first.slice(0, end + 1) : `${first.trimEnd()}…`
}

export function wrapShareText(text: string, width: number, measure: (value: string) => number): string[] {
  // Word boundaries for Latin text; code points for CJK and very long words.
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    const tokens = paragraph.match(/[A-Za-z0-9'’]+(?:[.,!?;:]|\s+)?|[^\uD800-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g) || []
    for (const token of tokens) {
      if (measure(line + token) <= width) { line += token; continue }
      if (line) { lines.push(line.trimEnd()); line = '' }
      if (measure(token) <= width) { line = token.trimStart(); continue }
      for (const character of token) {
        if (line && measure(line + character) > width) { lines.push(line); line = '' }
        line += character
      }
    }
    lines.push(line.trimEnd())
  }
  return lines
}

export function shareQrDataUrl(url: string) {
  return QRCode.toDataURL(url, { width: 240, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#0A1628', light: '#FFFFFF' } })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const timeout = window.setTimeout(() => reject(new Error('Image timed out')), 15000)
    img.crossOrigin = 'anonymous'
    img.onload = () => { clearTimeout(timeout); resolve(img) }
    img.onerror = () => { clearTimeout(timeout); reject(new Error('Could not load card artwork')) }
    img.src = src
  })
}

const palette = { night: '#0A1628', panel: '#14233B', gold: '#F4CE86', ink: '#F5F2FA', muted: '#AEBBD0' }
const bodyFont = '"PingFang SC", "Microsoft YaHei", Arial, sans-serif'
const displayFont = '"Songti SC", "Noto Serif SC", Georgia, serif'

/** Full text is paginated only above 8,000px to stay within mobile canvas limits. */
export async function renderShareImages(input: ShareImageInput): Promise<Blob[]> {
  const { kind, snapshot, url, locale } = input
  const zh = locale === 'zh'
  await document.fonts.ready
  const cards = kind === 'invite' ? [] : (snapshot?.cards || []).map(parseStoredDrawnCard).filter(card => card !== undefined)
  const [qr, ...art] = await Promise.all([loadImage(await shareQrDataUrl(url)), ...cards.map(d => loadImage(d.card.image))])
  const measuringCanvas = document.createElement('canvas')
  const measure = measuringCanvas.getContext('2d')!
  measure.font = `36px ${bodyFont}`
  const questionLines = snapshot?.question && kind !== 'invite' ? wrapShareText(snapshot.question, 900, text => measure.measureText(text).width) : []
  const copy = kind === 'invite'
    ? (zh ? '有些问题，换个角度就有了答案。\n抽取三张星曜牌，看看属于你的解读。' : 'A different perspective can open new possibilities.\nDraw three stars and discover your own reading.')
    : kind === 'full' ? sharePlainText(snapshot?.interpretation || '') : shareExcerpt(snapshot?.interpretation || '', locale)
  const copyLines = wrapShareText(copy, 900, text => measure.measureText(text).width)
  const textLines = questionLines.length ? [zh ? '我的问题' : 'MY QUESTION', ...questionLines, '', ...copyLines] : copyLines
  const lineHeight = 62
  const firstTextY = kind === 'invite' ? 640 : 730
  const maxLinesFirst = Math.floor((7900 - firstTextY - 360) / lineHeight)
  const pages: string[][] = []
  let remaining = [...textLines]
  pages.push(remaining.splice(0, maxLinesFirst))
  while (remaining.length) pages.push(remaining.splice(0, 110))
  const blobs: Blob[] = []
  for (let page = 0; page < pages.length; page++) {
    const startY = page === 0 ? firstTextY : 250
    const height = Math.max(1440, startY + pages[page].length * lineHeight + 380)
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = palette.night
    ctx.fillRect(0, 0, 1080, height)
    const glow = ctx.createRadialGradient(550, 260, 0, 550, 260, 750)
    glow.addColorStop(0, '#33294B'); glow.addColorStop(1, palette.night)
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 1080, Math.min(height, 1150))
    ctx.strokeStyle = '#F4CE8640'; ctx.lineWidth = 2; ctx.strokeRect(30, 30, 1020, height - 60)
    ctx.fillStyle = palette.gold; ctx.font = `600 34px ${bodyFont}`; ctx.fillText('✦  WhatsFate', 90, 112)
    ctx.fillStyle = palette.muted; ctx.font = `24px ${bodyFont}`
    ctx.fillText(zh ? '紫微星曜 · 一份新的视角' : 'THREE STARS · A NEW PERSPECTIVE', 90, 160)
    if (page === 0) {
      if (kind === 'invite') {
        ctx.fillStyle = palette.gold; ctx.font = `64px ${displayFont}`
        ctx.fillText(zh ? '送你一次占卜' : 'Your first reading', 90, 355)
        ctx.fillStyle = palette.ink; ctx.font = `bold 120px ${displayFont}`; ctx.fillText('10', 90, 540)
        ctx.font = `36px ${bodyFont}`; ctx.fillText(zh ? '积分 · 注册即可领取' : 'credits when you sign up', 260, 530)
      } else {
        cards.forEach((drawn, index) => {
          const x = 90 + index * 308; const y = index === 1 ? 230 : 254; const w = 284; const h = 370
          ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.clip()
          const img = art[index]; const scale = Math.max(w / img.width, h / img.height)
          ctx.drawImage(img, x + (w - img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale)
          const shade = ctx.createLinearGradient(0, y, 0, y + h)
          shade.addColorStop(0, '#00000010'); shade.addColorStop(1, '#000000DD')
          ctx.fillStyle = shade; ctx.fillRect(x, y, w, h); ctx.restore()
          ctx.strokeStyle = '#F4CE8670'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke()
          ctx.fillStyle = palette.ink; ctx.font = `bold ${zh ? 32 : 22}px ${bodyFont}`
          const name = zh ? drawn.card.nameZh : drawn.card.nameEn
          wrapShareText(name, w - 24, t => ctx.measureText(t).width).forEach((line, i) => ctx.fillText(line, x + 12, y + 270 + i * 28))
          ctx.fillStyle = palette.gold; ctx.font = `24px ${bodyFont}`
          ctx.fillText(drawn.isReversed ? (zh ? '逆位' : 'Reversed') : (zh ? '正位' : 'Upright'), x + 12, y + 344)
        })
      }
    }
    ctx.font = `36px ${bodyFont}`; ctx.fillStyle = palette.ink
    pages[page].forEach((line, index) => ctx.fillText(line, 90, startY + index * lineHeight))
    const footerY = height - 320
    ctx.strokeStyle = '#F4CE8640'; ctx.beginPath(); ctx.moveTo(90, footerY - 35); ctx.lineTo(990, footerY - 35); ctx.stroke()
    ctx.drawImage(qr, 750, footerY, 240, 240)
    ctx.fillStyle = palette.gold; ctx.font = `36px ${displayFont}`
    ctx.fillText(zh ? '看看属于你的解读' : 'Discover your reading', 90, footerY + 65)
    ctx.fillStyle = palette.ink; ctx.font = `28px ${bodyFont}`
    ctx.fillText(zh ? '注册领 10 积分 · 体验一次占卜' : 'Sign up for 10 credits · One reading', 90, footerY + 120)
    ctx.fillStyle = palette.muted; ctx.font = `26px ${bodyFont}`; ctx.fillText('www.whatsfate.net', 90, footerY + 175)
    ctx.font = `22px ${bodyFont}`
    ctx.fillText((zh ? '仅供娱乐与自我探索' : 'For entertainment and self-reflection') + (pages.length > 1 ? ` · ${page + 1}/${pages.length}` : ''), 90, footerY + 230)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Image export failed')), 'image/png'))
    blobs.push(blob)
    canvas.width = 0; canvas.height = 0
  }
  return blobs
}
