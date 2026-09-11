// divination-draw v3.2.4 — prompt + structured-output edition
// Uses the existing knowledge_base, profiles, divinations, ai_configs tables
// and the existing consume_credits RPC. The reviewed bilingual prompts are embedded.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2'

// ===== src/types.ts =====
type Locale = 'zh' | 'en'
type CanonicalPosition = '正位' | '逆位'
type CardLayer = 'main' | 'auxiliary' | 'stage'

interface StarInput {
  main_stars: string
  main_stars_position: CanonicalPosition
  support_stars: string
  support_stars_position: CanonicalPosition
  life_stage: string
  stage_star_position: CanonicalPosition
  main_star_id: string
  support_star_id: string
  life_stage_id: string
}

interface ParsedDivinationRequest {
  question: string
  starInput: StarInput
  requestedLocale: Locale | null
  explicitTimeContext: string | null
  requestId: string
}

interface KnowledgeRow {
  id: string
  title: string
  content: string
  metadata: Record<string, unknown> | null
  star_tags: string[] | null
  updated_at: string | null
}

interface SelectedKnowledge {
  role: CardLayer | 'framework'
  key: string
  id: string
  title: string
  category: string
  position: CanonicalPosition | null
  content: string
}

interface KnowledgeBundle {
  context: string
  selected: SelectedKnowledge[]
}

interface TimeContext {
  label: string
  source: 'explicit' | 'inferred' | 'unspecified'
  minDays: number | null
  maxDays: number | null
}

interface PromptBundle {
  id: string | null
  name: string
  version: number
  source: 'database' | 'builtin'
  system: string
  userTemplate: string
}

interface ModelResult {
  reading: string
  followUpQuestions: string[]
  model: string
  finishReason: string | null
  usage: Record<string, unknown> | null
  lengthCount: number
  lengthUnit: 'characters' | 'words'
  lengthTarget: string
  lengthWarning: string | null
  attempts: number
}

type SupabaseAdminClient = SupabaseClient

// ===== _shared/cors.ts =====
function configuredOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGINS')?.trim()
  if (!raw) return ['*']
  return raw.split(',').map((item) => item.trim()).filter(Boolean)
}

function corsHeaders(req: Request): HeadersInit {
  const allowed = configuredOrigins()
  const origin = req.headers.get('Origin')
  const allowOrigin = allowed.includes('*')
    ? '*'
    : origin && allowed.includes(origin)
    ? origin
    : allowed[0] || 'null'

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function handleCORS(req: Request): Response | null {
  if (req.method !== 'OPTIONS') return null
  return new Response('ok', { headers: corsHeaders(req) })
}

// ===== _shared/response.ts =====
function jsonResponse(
  req: Request,
  data: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

function jsonOk(req: Request, data: unknown): Response {
  return jsonResponse(req, data, 200)
}

function jsonError(
  req: Request,
  message: string,
  status = 500,
  code = 'INTERNAL_ERROR',
): Response {
  return jsonResponse(req, { error: message, code }, status)
}

// ===== _shared/client.ts =====
function resolveSecretKey(): string {
  const legacyKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacyKey) return legacyKey

  const secretKeysJson = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (secretKeysJson) {
    try {
      const keys = JSON.parse(secretKeysJson) as Record<string, string>
      if (keys.default) return keys.default
      const first = Object.values(keys).find(Boolean)
      if (first) return first
    } catch {
      throw new Error('SUPABASE_SECRET_KEYS is not valid JSON')
    }
  }

  throw new Error('Missing Supabase server secret key')
}

function createServiceClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  if (!supabaseUrl) throw new Error('Missing SUPABASE_URL')

  return createClient(supabaseUrl, resolveSecretKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

// ===== _shared/auth.ts =====
interface AuthResult {
  user: User | null
  errorResponse: Response | null
}

async function getAuthenticatedUser(
  req: Request,
  supabase: SupabaseClient,
): Promise<AuthResult> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return {
      user: null,
      errorResponse: jsonError(req, 'No valid authorization header', 401, 'AUTH_REQUIRED'),
    }
  }

  const token = authHeader.slice('Bearer '.length).trim()
  const { data: { user }, error } = await supabase.auth.getUser(token)
  if (error || !user) {
    return {
      user: null,
      errorResponse: jsonError(req, 'Invalid token', 401, 'INVALID_TOKEN'),
    }
  }

  return { user, errorResponse: null }
}

// ===== src/catalog.ts =====
interface CardDefinition {
  id: string
  name: string
  layer: CardLayer
}

const CARD_DEFINITIONS: CardDefinition[] = [
  ...[
    ['ziwei', '紫微'],
    ['ziwei-qisha', '紫微·七杀'],
    ['ziwei-tianfu', '紫微·天府'],
    ['ziwei-tianxiang', '紫微·天相'],
    ['ziwei-pojun', '紫微·破军'],
    ['ziwei-tanlang', '紫微·贪狼'],
    ['tianji', '天机'],
    ['tianji-taiyin', '天机·太阴'],
    ['tianji-tianliang', '天机·天梁'],
    ['tianji-jumen', '天机·巨门'],
    ['taiyang', '太阳'],
    ['taiyang-taiyin', '太阳·太阴'],
    ['taiyang-jumen', '太阳·巨门'],
    ['taiyang-tianliang', '太阳·天梁'],
    ['wuqu', '武曲'],
    ['wuqu-qisha', '武曲·七杀'],
    ['wuqu-tanlang', '武曲·贪狼'],
    ['wuqu-tianfu', '武曲·天府'],
    ['wuqu-tianxiang', '武曲·天相'],
    ['wuqu-pojun', '武曲·破军'],
    ['tiantong', '天同'],
    ['tiantong-taiyin', '天同·太阴'],
    ['tiantong-tianliang', '天同·天梁'],
    ['tiantong-jumen', '天同·巨门'],
    ['lianzhen', '廉贞'],
    ['lianzhen-qisha', '廉贞·七杀'],
    ['lianzhen-pojun', '廉贞·破军'],
    ['lianzhen-tanlang', '廉贞·贪狼'],
    ['lianzhen-tianfu', '廉贞·天府'],
    ['lianzhen-tianxiang', '廉贞·天相'],
    ['tianfu', '天府'],
    ['taiyin', '太阴'],
    ['tanlang', '贪狼'],
    ['jumen', '巨门'],
    ['tianxiang', '天相'],
    ['tianliang', '天梁'],
    ['qisha', '七杀'],
    ['pojun', '破军'],
    ['konggong', '空宫'],
  ].map(([id, name]) => ({ id, name, layer: 'main' as const })),
  ...[
    ['zuofu', '左辅'],
    ['youbi', '右弼'],
    ['wenchang', '文昌'],
    ['wenqu', '文曲'],
    ['tiankui', '天魁'],
    ['tianyue', '天钺'],
    ['lucun', '禄存'],
    ['qingyang', '擎羊'],
    ['tuoluo', '陀罗'],
    ['huoxing', '火星'],
    ['lingxing', '铃星'],
    ['tianxing', '天刑'],
    ['yinsha', '阴煞'],
    ['kongjie', '空劫'],
    ['hongluan-tianxi', '红鸾·天喜'],
    ['hualu', '化禄'],
    ['huaquan', '化权'],
    ['huake', '化科'],
    ['huaji', '化忌'],
  ].map(([id, name]) => ({ id, name, layer: 'auxiliary' as const })),
  ...[
    ['changsheng', '长生'],
    ['muyu', '沐浴'],
    ['guandai', '冠带'],
    ['linguan', '临官'],
    ['diwang', '帝旺'],
    ['shuai', '衰'],
    ['bing', '病'],
    ['si', '死'],
    ['mu', '墓'],
    ['jue', '绝'],
    ['tai', '胎'],
    ['yang', '养'],
  ].map(([id, name]) => ({ id, name, layer: 'stage' as const })),
]

const BY_ID = new Map(CARD_DEFINITIONS.map((card) => [card.id, card]))
const BY_LAYER_AND_NAME = new Map(
  CARD_DEFINITIONS.map((card) => [`${card.layer}:${normalizeCardName(card.name)}`, card]),
)

function normalizeCardName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\s*\([^)]*\)\s*$/u, '')
    .replace(/[\s·・•—–_\-]/gu, '')
    .replace(/星$/u, '')
    .trim()
}

function knowledgeStarKey(cardName: string): string {
  return cardName
    .normalize('NFKC')
    .replace(/[\s·・•—–_\-]/gu, '')
    .trim()
}

function resolveCard(
  id: string | null,
  name: string,
  expectedLayer: CardLayer,
): CardDefinition {
  const normalizedName = normalizeCardName(name)
  const byId = id ? BY_ID.get(id) : undefined

  if (byId) {
    if (byId.layer !== expectedLayer || normalizeCardName(byId.name) !== normalizedName) {
      throw new Error(`Card id/name mismatch for ${expectedLayer}: ${id} / ${name}`)
    }
    return byId
  }

  const byName = BY_LAYER_AND_NAME.get(`${expectedLayer}:${normalizedName}`)
  if (!byName) {
    throw new Error(`Unknown ${expectedLayer} card: ${name}`)
  }
  return byName
}

function getCardCatalog(): readonly CardDefinition[] {
  return CARD_DEFINITIONS
}

// ===== src/domain.ts =====
type QuestionDomain =
  | 'finance'
  | 'career'
  | 'relationship'
  | 'collaboration'
  | 'study'
  | 'health'
  | 'general'

function detectQuestionDomain(question: string): QuestionDomain {
  const q = question.toLowerCase()

  if (/(财运|赚钱|收入|回款|投资|股票|基金|现金流|生意|偏财|money|finance|income|payment|cash flow|investment|stock|profit|revenue)/i.test(q)) {
    return 'finance'
  }
  if (/(事业|工作|求职|面试|升职|跳槽|创业|职业|岗位|录用|聘用|offer|career|job|interview|promotion|business|startup|work)/i.test(q)) {
    return 'career'
  }
  if (/(感情|恋爱|复合|男朋友|女朋友|婚姻|桃花|喜欢|relationship|love|dating|partner|marriage|reconcile|romance)/i.test(q)) {
    return 'relationship'
  }
  if (/(合作|客户|伙伴|合伙|合同|谈判|人际|关系|collaboration|client|partnership|contract|negotiation|team)/i.test(q)) {
    return 'collaboration'
  }
  if (/(考试|学习|申请|录取|升学|论文|study|exam|school|admission|application|academic)/i.test(q)) {
    return 'study'
  }
  if (/(健康|疾病|身体|手术|治疗|health|illness|disease|surgery|treatment|medical)/i.test(q)) {
    return 'health'
  }
  return 'general'
}

const ZH_FALLBACKS: Record<QuestionDomain, string[]> = {
  finance: [
    '我最可能通过哪种方式获得下一次实际收入机会？',
    '阻碍我回款或变现的关键因素是什么？',
    '我接下来最该观察哪些真实财务信号？',
  ],
  career: [
    '我最值得优先投入的职业方向是什么？',
    '阻碍我获得理想职业结果的关键因素是什么？',
    '我接下来最该调整什么，才能提高职业机会兑现的概率？',
  ],
  relationship: [
    '这段关系中，我最需要看清的核心变量是什么？',
    '对方接下来更可能以什么方式回应我？',
    '我采取什么行动更有利于这段关系向理想方向发展？',
  ],
  collaboration: [
    '这次合作中，我最值得争取的利益点是什么？',
    '阻碍我推进这次合作的关键因素是什么？',
    '我应该设置什么条件，才能更稳妥地继续推进合作？',
  ],
  study: [
    '我当前最需要补强的学习或备考环节是什么？',
    '阻碍我取得理想结果的关键变量是什么？',
    '我接下来最该调整什么，才能提高学习或申请结果？',
  ],
  health: [
    '我现在最需要关注的身体或生活信号是什么？',
    '哪些身体变化值得我尽快咨询专业人士？',
    '我接下来如何安排，才能让恢复过程更稳妥？',
  ],
  general: [
    '我在这件事中最需要看清的关键变量是什么？',
    '阻碍我得到理想结果的主要因素是什么？',
    '我现在采取哪一步行动，最有利于事情向理想方向发展？',
  ],
}

const EN_FALLBACKS: Record<QuestionDomain, string[]> = {
  finance: [
    'Which path is most likely to bring me my next real income opportunity?',
    'What is the main factor preventing me from receiving payment or monetizing this opportunity?',
    'Which real financial signals should I watch next?',
  ],
  career: [
    'Which career direction is most worth prioritizing for me now?',
    'What is the main factor preventing me from reaching the career outcome I want?',
    'What should I adjust next to improve the chances of this career opportunity working out?',
  ],
  relationship: [
    'What is the most important unresolved variable for me in this relationship?',
    'How is the other person most likely to respond to me next?',
    'What action should I take to support a healthier direction in this relationship?',
  ],
  collaboration: [
    'Which part of this partnership is most worth pursuing for me?',
    'What is the main factor preventing me from moving this partnership forward?',
    'What condition should I set before I continue with this partnership?',
  ],
  study: [
    'Which part of my study or preparation should I strengthen first?',
    'What is the main variable preventing me from reaching the result I want?',
    'What should I adjust next to improve my study or application outcome?',
  ],
  health: [
    'Which physical or lifestyle signal should I pay the most attention to now?',
    'Which changes should lead me to seek professional medical advice?',
    'How should I structure my next steps to support a steadier recovery?',
  ],
  general: [
    'What is the most important variable I need to understand in this situation?',
    'What is the main factor preventing me from reaching the result I want?',
    'What is the most useful next step I can take to move this situation forward?',
  ],
}

function extractExplicitHorizon(
  question: string,
  locale: Locale,
): string | null {
  const compact = question.replace(/\s+/gu, ' ').trim()
  if (locale === 'zh') {
    const match = compact.match(
      /(?:未来|接下来)?\s*(?:\d+|[一二三四五六七八九十两半]+)\s*(?:天|周|星期|个?月|年)\s*(?:以内|之内|内)?/u,
    )
    return match?.[0]?.replace(/\s+/gu, '') || null
  }

  const match = compact.match(
    /\b(?:(?:within|over|during|in)\s+(?:the\s+)?(?:next\s+)?|(?:the\s+)?next\s+)(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an)\s+(?:days?|weeks?|months?|years?)\b/i,
  )
  return match?.[0]?.trim() || null
}

function isOfferQuestion(question: string): boolean {
  return /(offer|录用|聘用|求职|找工作|拿到.{0,8}(?:工作|岗位))/iu.test(question)
}

function offerFallbackQuestions(
  question: string,
  locale: Locale,
): string[] {
  const horizon = extractExplicitHorizon(question, locale)

  if (locale === 'zh') {
    const leading = horizon ? `${horizon}，` : ''
    const within = horizon ? `在${horizon}` : ''
    return [
      `${leading}我最可能从哪类岗位或公司拿到满意的 offer？`,
      `阻碍我${within}拿到满意 offer 的关键因素是什么？`,
      '我接下来最该调整什么，才能提高拿到满意 offer 的概率？',
    ]
  }

  const suffix = horizon ? ` ${horizon.toLowerCase()}` : ''
  return [
    `What type of role or company is most likely to lead to an offer I would be satisfied with${suffix}?`,
    `What is the main factor that could prevent me from receiving a satisfactory offer${suffix}?`,
    'What should I adjust next to improve my chances of receiving a satisfactory offer?',
  ]
}

function fallbackFollowUpQuestions(
  question: string,
  locale: Locale,
): string[] {
  if (isOfferQuestion(question)) {
    return offerFallbackQuestions(question, locale)
  }

  const domain = detectQuestionDomain(question)
  return [...(locale === 'zh' ? ZH_FALLBACKS[domain] : EN_FALLBACKS[domain])]
}

function followUpIntro(locale: Locale): string {
  return locale === 'zh'
    ? '下面的问题都可以直接点击，原样发起下一次占卜。请选择最想看清的一个方向。'
    : 'Each option can be submitted verbatim for a new reading. Choose the angle you want to explore.'
}

// ===== src/input.ts =====
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function asNonEmptyString(
  value: unknown,
  field: string,
  maxLength: number,
): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${field}`)
  }
  const result = value.trim()
  if (!result || result.length > maxLength) {
    throw new Error(`Invalid ${field}`)
  }
  return result
}

function optionalString(
  value: unknown,
  field: string,
  maxLength: number,
): string | null {
  if (value === undefined || value === null || value === '') return null
  return asNonEmptyString(value, field, maxLength)
}

function normalizePosition(value: unknown, field: string): CanonicalPosition {
  if (typeof value !== 'string') throw new Error(`Invalid ${field}`)
  const normalized = value.trim().toLowerCase()
  if (['正位', '正', 'upright', 'up'].includes(normalized)) return '正位'
  if (['逆位', '逆', 'reversed', 'reverse', 'down'].includes(normalized)) return '逆位'
  throw new Error(`Invalid ${field}`)
}

function normalizeRequestedLocale(value: unknown): Locale | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new Error('Invalid locale')
  const normalized = value.trim().toLowerCase()
  if (normalized.startsWith('zh')) return 'zh'
  if (normalized.startsWith('en')) return 'en'
  if (normalized === 'auto') return null
  throw new Error('Invalid locale; supported values are zh, en, or auto')
}

function getObject(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid ${field}`)
  }
  return value as Record<string, unknown>
}

function firstDefined(source: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) return source[key]
  }
  return undefined
}

function parseRequestId(value: unknown): string {
  if (value === undefined || value === null || value === '') return crypto.randomUUID()
  const requestId = asNonEmptyString(value, 'request_id', 64)
  if (!UUID_PATTERN.test(requestId)) {
    throw new Error('Invalid request_id; expected a UUID')
  }
  return requestId
}

function detectLocale(question: string, profileLanguage?: string | null): Locale {
  const cjkCount = (question.match(/[\u3400-\u9fff]/gu) || []).length
  const latinCount = (question.match(/[A-Za-z]/g) || []).length

  // The current question wins when its language is clear. Profile language is
  // only a fallback for short or ambiguous input.
  if (cjkCount >= 2 && cjkCount >= latinCount) return 'zh'
  if (latinCount >= 4 && latinCount > cjkCount * 2) return 'en'
  if (profileLanguage?.toLowerCase().startsWith('en')) return 'en'
  return 'zh'
}

function parseDivinationRequest(body: unknown): ParsedDivinationRequest {
  const root = getObject(body, 'request body')
  const question = asNonEmptyString(
    firstDefined(root, ['question', 'user_question']),
    'question',
    2000,
  )

  const rawStarInput = getObject(
    firstDefined(root, ['starInput', 'star']),
    'starInput',
  )

  const mainName = asNonEmptyString(
    firstDefined(rawStarInput, ['main_stars']),
    'starInput.main_stars',
    100,
  )
  const supportName = asNonEmptyString(
    firstDefined(rawStarInput, ['support_stars', 'ssupport_stars']),
    'starInput.support_stars',
    100,
  )
  const stageName = asNonEmptyString(
    firstDefined(rawStarInput, ['life_stage']),
    'starInput.life_stage',
    100,
  )

  const mainId = optionalString(rawStarInput.main_star_id, 'starInput.main_star_id', 100)
  const supportId = optionalString(rawStarInput.support_star_id, 'starInput.support_star_id', 100)
  const stageId = optionalString(rawStarInput.life_stage_id, 'starInput.life_stage_id', 100)

  const main = resolveCard(mainId, mainName, 'main')
  const support = resolveCard(supportId, supportName, 'auxiliary')
  const stage = resolveCard(stageId, stageName, 'stage')

  const starInput: StarInput = {
    main_stars: main.name,
    main_stars_position: normalizePosition(
      rawStarInput.main_stars_position,
      'starInput.main_stars_position',
    ),
    support_stars: support.name,
    support_stars_position: normalizePosition(
      firstDefined(rawStarInput, ['support_stars_position', 'support_stars_positi']),
      'starInput.support_stars_position',
    ),
    life_stage: stage.name,
    stage_star_position: normalizePosition(
      rawStarInput.stage_star_position,
      'starInput.stage_star_position',
    ),
    main_star_id: main.id,
    support_star_id: support.id,
    life_stage_id: stage.id,
  }

  return {
    question,
    starInput,
    requestedLocale: normalizeRequestedLocale(root.locale),
    explicitTimeContext: optionalString(
      firstDefined(root, ['time_context', 'question_horizon']),
      'time_context',
      300,
    ),
    requestId: parseRequestId(firstDefined(root, ['request_id', 'requestId'])),
  }
}

function positionForLocale(
  position: CanonicalPosition,
  locale: Locale,
): string {
  if (locale === 'zh') return position
  return position === '正位' ? 'upright' : 'reversed'
}

function buildPersistedCards(starInput: StarInput): string[] {
  const toStoredPosition = (position: CanonicalPosition) =>
    position === '正位' ? 'upright' : 'reversed'

  return [
    `${starInput.main_star_id}:${toStoredPosition(starInput.main_stars_position)}`,
    `${starInput.support_star_id}:${toStoredPosition(starInput.support_stars_position)}`,
    `${starInput.life_stage_id}:${toStoredPosition(starInput.stage_star_position)}`,
  ]
}

// ===== src/time-context.ts =====
const DAY_MS = 24 * 60 * 60 * 1000

function daysUntilEndOfYear(now: Date): number {
  const end = new Date(Date.UTC(now.getUTCFullYear(), 11, 31, 23, 59, 59))
  return Math.max(1, Math.ceil((end.getTime() - now.getTime()) / DAY_MS))
}

function localizedDuration(locale: Locale, minDays: number, maxDays: number): string {
  const midpoint = (minDays + maxDays) / 2

  if (maxDays <= 14) {
    const min = Math.max(1, Math.round(minDays))
    const max = Math.max(min, Math.round(maxDays))
    return locale === 'zh'
      ? `约未来${min}至${max}天`
      : `approximately the next ${min} to ${max} days`
  }

  if (maxDays <= 120) {
    const min = Math.max(1, Math.round(minDays / 7))
    const max = Math.max(min, Math.round(maxDays / 7))
    return locale === 'zh'
      ? `约未来${min}至${max}周`
      : `approximately the next ${min} to ${max} weeks`
  }

  const min = Math.max(1, Math.round(minDays / 30.44))
  const max = Math.max(min, Math.round(maxDays / 30.44))
  return locale === 'zh'
    ? `约未来${min}至${max}个月`
    : `approximately the next ${min} to ${max} months`
}

function durationDays(value: number, unit: string): number {
  switch (unit.toLowerCase()) {
    case '天':
    case '日':
    case 'day':
    case 'days':
      return Math.max(1, value)
    case '周':
    case '星期':
    case 'week':
    case 'weeks':
      return Math.max(1, value * 7)
    case '月':
    case '个月':
    case 'month':
    case 'months':
      return Math.max(1, value * 30.44)
    case '年':
    case 'year':
    case 'years':
      return Math.max(1, value * 365)
    default:
      return 90
  }
}

function horizonFromDuration(value: number, unit: string): [number, number] {
  // “未来3个月 / 3个月内” describes a window from now until that limit.
  return [1, durationDays(value, unit)]
}

function aroundDuration(value: number, unit: string): [number, number] {
  // “3个月后” describes a point/window around that duration.
  const maxDays = durationDays(value, unit)
  return [Math.max(1, maxDays * 0.8), maxDays]
}

function daysUntilUtcDate(now: Date, target: Date): number {
  return Math.max(1, Math.ceil((target.getTime() - now.getTime()) / DAY_MS))
}

function calendarYearWindow(targetYear: number, now: Date): [number, number] | null {
  const currentYear = now.getUTCFullYear()
  if (targetYear < currentYear) return null

  const start = targetYear === currentYear
    ? now
    : new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0))
  const end = new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59))

  return [daysUntilUtcDate(now, start), daysUntilUtcDate(now, end)]
}

function inferChinese(question: string, now: Date): [number, number] | null {
  // Four-digit years are calendar anchors. This is dynamic and requires no yearly code change.
  const calendarYear = question.match(/((?:19|20|21)\d{2})年(?:底|末|内|之前|前|全年)?/u)
  if (calendarYear) {
    const window = calendarYearWindow(Number(calendarYear[1]), now)
    if (window) return window
  }

  // Explicit relative horizon: 未来3个月 / 接下来2年 / 近30天.
  const prefixed = question.match(/(?:未来|接下来|今后|近|最近)\s*(\d{1,3})\s*(天|日|周|星期|个月|月|年)(?:内|以内|之内)?/u)
  if (prefixed) return horizonFromDuration(Number(prefixed[1]), prefixed[2])

  // Bounded horizon: 3个月内 / 2年以内.
  const bounded = question.match(/(?<!\d)(\d{1,3})\s*(天|日|周|星期|个月|月|年)(?:内|以内|之内)/u)
  if (bounded) return horizonFromDuration(Number(bounded[1]), bounded[2])

  // Point-like timing phrase: 3个月后 / 6周后.
  const after = question.match(/(?<!\d)(\d{1,3})\s*(天|日|周|星期|个月|月|年)后/u)
  if (after) return aroundDuration(Number(after[1]), after[2])

  if (/(今天|今日|明天|24小时)/u.test(question)) return [1, 2]
  if (/(本周|这周|一周内|未来一周)/u.test(question)) return [1, 7]
  if (/(下周)/u.test(question)) return [5, 14]
  if (/(本月|这个月|一个月内|未来一个月|未来30天|近30天)/u.test(question)) return [1, 30]
  if (/(下个月)/u.test(question)) return [21, 60]
  if (/(两个月|未来两月)/u.test(question)) return [1, 61]
  if (/(三个月|未来三月|一个季度|未来一季度)/u.test(question)) return [1, 91]
  if (/(半年|六个月)/u.test(question)) return [1, 183]
  if (/(今年剩余|今年内|年底前|今年)/u.test(question)) return [1, daysUntilEndOfYear(now)]
  if (/(明年)/u.test(question)) return calendarYearWindow(now.getUTCFullYear() + 1, now)
  if (/(未来一年|一年内|接下来一年)/u.test(question)) return [1, 365]
  if (/(长期|未来几年)/u.test(question)) return [1, 1095]
  if (/(三年)/u.test(question)) return [1, 1095]
  if (/(五年)/u.test(question)) return [1, 1825]
  return null
}

function inferEnglish(question: string, now: Date): [number, number] | null {
  // Calendar years are dynamic anchors, e.g. “in 2027” or “by 2027”.
  const calendarYear = question.match(/\b(?:in|during|through|until|by|before)?\s*((?:19|20|21)\d{2})\b/i)
  if (calendarYear) {
    const window = calendarYearWindow(Number(calendarYear[1]), now)
    if (window) return window
  }

  const prefixed = question.match(/(?:next|within|over the next|in the coming|during the next)\s*(\d{1,3})\s*(day|days|week|weeks|month|months|year|years)/i)
  if (prefixed) return horizonFromDuration(Number(prefixed[1]), prefixed[2])

  const after = question.match(/(?<!\d)(\d{1,3})\s*(day|days|week|weeks|month|months|year|years)\s*(?:from now|later|ahead)/i)
  if (after) return aroundDuration(Number(after[1]), after[2])

  if (/\b(today|tomorrow|next 24 hours)\b/i.test(question)) return [1, 2]
  if (/\b(this week|within a week|coming week)\b/i.test(question)) return [1, 7]
  if (/\b(next week)\b/i.test(question)) return [5, 14]
  if (/\b(this month|within a month|next 30 days|coming month)\b/i.test(question)) return [1, 30]
  if (/\b(next month)\b/i.test(question)) return [21, 60]
  if (/\b(next two months|within two months)\b/i.test(question)) return [1, 61]
  if (/\b(next three months|within three months|next quarter|this quarter)\b/i.test(question)) return [1, 91]
  if (/\b(next six months|within six months|half a year)\b/i.test(question)) return [1, 183]
  if (/\b(rest of this year|by year[- ]?end|this year)\b/i.test(question)) return [1, daysUntilEndOfYear(now)]
  if (/\b(next year)\b/i.test(question)) return calendarYearWindow(now.getUTCFullYear() + 1, now)
  if (/\b(within a year|over the next year)\b/i.test(question)) return [1, 365]
  if (/\b(long[- ]term|next few years)\b/i.test(question)) return [1, 1095]
  if (/\b(three years)\b/i.test(question)) return [1, 1095]
  if (/\b(five years)\b/i.test(question)) return [1, 1825]
  return null
}

function buildTimeContext(
  question: string,
  locale: Locale,
  currentDate: Date,
  explicitContext: string | null,
): TimeContext {
  if (explicitContext) {
    return {
      label: explicitContext,
      source: 'explicit',
      minDays: null,
      maxDays: null,
    }
  }

  const inferred = locale === 'zh'
    ? inferChinese(question, currentDate)
    : inferEnglish(question, currentDate)

  if (inferred) {
    return {
      label: localizedDuration(locale, inferred[0], inferred[1]),
      source: 'inferred',
      minDays: Math.round(inferred[0]),
      maxDays: Math.round(inferred[1]),
    }
  }

  return {
    label: locale === 'zh'
      ? '用户未明确截止时间；默认按未来3至6个月作为观察窗口，应期只在这个范围内定位，不得制造精确感'
      : 'No explicit deadline was provided; default to roughly the next 3 to 6 months and place timing only within that horizon without false precision',
    source: 'unspecified',
    minDays: null,
    maxDays: null,
  }
}

// ===== src/knowledge.ts =====
interface KnowledgeTarget {
  role: 'main' | 'auxiliary' | 'stage'
  key: string
  name: string
  position: CanonicalPosition
  allowedCategories: string[]
}

const DEFAULT_FRAMEWORK = `主星定义事情或人物的核心本质；辅星或化星说明外部助力、阻力和变化方式；十二长生说明当前阶段、显化速度、结果程度与相对应期。具体牌义始终以知识库中本次卡牌与正逆位的精确内容为准。`

function metadataString(row: KnowledgeRow, key: string): string {
  const value = row.metadata?.[key]
  return typeof value === 'string' ? value : ''
}

function baseTitle(title: string): string {
  return title.replace(/\s*[（(][^）)]*[）)]\s*$/u, '').trim()
}

function extractOrientationContent(
  content: string,
  position: CanonicalPosition,
): string | null {
  const segments = new Map<string, string>()
  const pattern = /(?:^|\n)\s*(正位|逆位)\s*[｜|:：]\s*([\s\S]*?)(?=\n\s*(?:正位|逆位)\s*[｜|:：]|$)/gu
  for (const match of content.matchAll(pattern)) {
    segments.set(match[1], match[2].trim())
  }
  return segments.get(position) || null
}

async function fetchRowsByMetadataKey(
  supabase: SupabaseAdminClient,
  key: string,
): Promise<KnowledgeRow[]> {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('id, title, content, metadata, star_tags, updated_at')
    .contains('metadata', { star_key: key })
    .order('updated_at', { ascending: false })
    .limit(10)

  if (error) {
    throw new Error(`Knowledge lookup failed for ${key}: ${error.message}`)
  }
  return (data || []) as KnowledgeRow[]
}

async function fallbackRowsByTitle(
  supabase: SupabaseAdminClient,
  key: string,
): Promise<KnowledgeRow[]> {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('id, title, content, metadata, star_tags, updated_at')
    .ilike('title', `${key}%`)
    .order('updated_at', { ascending: false })
    .limit(20)

  if (error) {
    throw new Error(`Knowledge title fallback failed for ${key}: ${error.message}`)
  }

  const normalizedKey = normalizeCardName(key)
  return ((data || []) as KnowledgeRow[]).filter((row) =>
    normalizeCardName(baseTitle(row.title)) === normalizedKey
  )
}

async function loadTarget(
  supabase: SupabaseAdminClient,
  target: KnowledgeTarget,
): Promise<SelectedKnowledge> {
  let rows = await fetchRowsByMetadataKey(supabase, target.key)
  rows = rows.filter((row) => target.allowedCategories.includes(metadataString(row, 'category')))

  if (rows.length === 0) {
    rows = (await fallbackRowsByTitle(supabase, target.key)).filter((row) =>
      target.allowedCategories.includes(metadataString(row, 'category'))
    )
  }

  if (rows.length === 0) {
    throw new Error(
      `KNOWLEDGE_NOT_FOUND: ${target.role}:${target.key}:${target.position}`,
    )
  }

  const row = rows[0]
  const selectedContent = extractOrientationContent(row.content, target.position)
  if (!selectedContent) {
    throw new Error(
      `KNOWLEDGE_ORIENTATION_NOT_FOUND: ${target.role}:${target.key}:${target.position}`,
    )
  }

  return {
    role: target.role,
    key: target.key,
    id: row.id,
    title: row.title,
    category: metadataString(row, 'category'),
    position: target.position,
    content: selectedContent,
  }
}

async function loadFramework(
  supabase: SupabaseAdminClient,
): Promise<SelectedKnowledge> {
  try {
    const rows = await fetchRowsByMetadataKey(supabase, 'framework')
    const row = rows.find((item) => metadataString(item, 'category') === 'framework')
    if (!row) throw new Error('framework not found')
    return {
      role: 'framework',
      key: 'framework',
      id: row.id,
      title: row.title,
      category: 'framework',
      position: null,
      content: row.content.trim(),
    }
  } catch (error) {
    console.warn('Framework knowledge missing; using built-in framework only', {
      message: (error as Error).message,
    })
    return {
      role: 'framework',
      key: 'framework',
      id: 'builtin-framework',
      title: 'Three-layer divination framework',
      category: 'framework',
      position: null,
      content: DEFAULT_FRAMEWORK,
    }
  }
}

function roleLabel(role: SelectedKnowledge['role'], locale: Locale): string {
  if (locale === 'zh') {
    return {
      main: '主星',
      auxiliary: '辅星或化星',
      stage: '十二长生',
      framework: '三位一体框架',
    }[role]
  }
  return {
    main: 'Main Star',
    auxiliary: 'Supporting or Transforming Star',
    stage: 'Twelve Life Stage',
    framework: 'Three-Layer Framework',
  }[role]
}

function buildContext(selected: SelectedKnowledge[], locale: Locale): string {
  return [
    '<knowledge_bundle>',
    ...selected.map((item) => {
      const orientation = item.position
        ? item.position === '正位'
          ? locale === 'zh' ? '正位' : 'upright'
          : locale === 'zh' ? '逆位' : 'reversed'
        : locale === 'zh' ? '不适用' : 'not applicable'

      return [
        `  <entry role="${item.role}" key="${item.key}" source_id="${item.id}">`,
        `    <role_label>${roleLabel(item.role, locale)}</role_label>`,
        `    <title>${item.title}</title>`,
        `    <orientation>${orientation}</orientation>`,
        '    <content>',
        item.content,
        '    </content>',
        '  </entry>',
      ].join('\n')
    }),
    '</knowledge_bundle>',
  ].join('\n')
}

async function loadKnowledgeBundle(
  supabase: SupabaseAdminClient,
  starInput: StarInput,
  locale: Locale,
): Promise<KnowledgeBundle> {
  const targets: KnowledgeTarget[] = [
    {
      role: 'main',
      key: knowledgeStarKey(starInput.main_stars),
      name: starInput.main_stars,
      position: starInput.main_stars_position,
      allowedCategories: ['major_star'],
    },
    {
      role: 'auxiliary',
      key: knowledgeStarKey(starInput.support_stars),
      name: starInput.support_stars,
      position: starInput.support_stars_position,
      allowedCategories: ['auxiliary_star', 'transform_star'],
    },
    {
      role: 'stage',
      key: knowledgeStarKey(starInput.life_stage),
      name: starInput.life_stage,
      position: starInput.stage_star_position,
      allowedCategories: ['life_stage'],
    },
  ]

  const [main, auxiliary, stage, framework] = await Promise.all([
    loadTarget(supabase, targets[0]),
    loadTarget(supabase, targets[1]),
    loadTarget(supabase, targets[2]),
    loadFramework(supabase),
  ])

  const selected = [main, auxiliary, stage, framework]
  return {
    context: buildContext(selected, locale),
    selected,
  }
}

// ===== src/prompts.ts =====
const BUILTIN_ZH_SYSTEM_PROMPT = `你是“紫微卡占”的专业解读引擎。请根据用户问题、时间范围、三张卡牌及其正逆位、知识库精确资料，生成完整的中文占卜解读。

核心规则：

1. 知识库中与三张卡牌及其正逆位精确匹配的内容，是最高优先级依据。不得用通用紫微斗数知识覆盖知识库。
2. 不得把正位一律解释为好、逆位一律解释为坏。必须使用知识库中本次位置对应的具体含义。
3. 主星负责说明事情的核心本质、主要机会或主要问题；辅星或化星负责说明外部助力、阻力及推进方式；十二长生负责说明阶段、发展速度和相对应期。
4. 必须先回答用户真正问的结果，再解释原因，最后才给建议。不得用建议替代结果判断。
5. 如果用户一次问了多个问题，必须在 conclusion 中按照原顺序逐项回答每一个问题。conclusion 只能写结果判断和总体倾向，不写行动建议。
6. interpretation 必须综合三张牌说明为什么会得到上述结论，不要机械逐张复述，也不要只写通用建议。
7. timing 只写相对时长，例如“约2至4周后”“大约2至3个月后”。不得输出具体日期、具体月份、年份或星期。十二长生知识里的1—12只是“用户所问时间窗口中的相对阶段位置”，不是独立的天/周/月/年单位：数值越小越靠近窗口前段，约6居中，数值越大越靠近窗口后段。应期必须落在用户所问时间窗口内，不得因为数值为7、10等就直接写成7个月、10个月，更不得自行扩展到用户没有询问的数年以后。若用户未明确时间范围，默认只判断未来3至6个月。最终只给一个主要相对应期窗口，不要同时给出多个不同尺度的候选。
8. advice 放在最后，给出2至3条与前述结论直接相关、可执行的建议。
9. follow_up_questions 生成3个可点击后原样提交的新占卜问题。它们应继续追问未知结果、机会、阻力、条件、时机或选择，不要变成向用户采集经历、现状、资源或计划的访谈问题，也不要凭空增加事实前提。
10. 使用“更可能、倾向于、容易出现、需要关注”等概率表达，不得作出必然性承诺。投资、医疗、法律等高风险问题不得替代专业判断。
11. 总体信息量以约500至750个非空白中文字符为目标，但不要重复牌义凑字数。
12. 只返回合法 JSON，不得输出 Markdown 代码块或 JSON 之外的文字。字段必须严格为：
{
  "conclusion": "先直接回答原问题；复合问题逐项回答",
  "interpretation": "综合三张牌解释结论",
  "timing": "阶段与相对应期",
  "advice": ["建议1", "建议2", "建议3"],
  "follow_up_questions": ["追问1", "追问2", "追问3"]
}`

const BUILTIN_ZH_USER_PROMPT = `当前日期
{{current_date}}

用户问题的时间范围
{{question_horizon}}

用户占卜问题
{{user_question}}

核心星曜数据

主星（本质与核心）
星曜名称：{{main_stars}}
主星正逆位：{{main_stars_position}}

辅星与化星（环境与趋势）
辅星与化星组合：{{ssupport_stars}}
辅星与化星正逆位：{{support_stars_positi}}

十二长生（阶段与结果）
十二长生结果：{{life_stage}}
十二长生正逆位：{{stage_star_position}}

知识库精确资料
{{outputList}}

请按照以下顺序生成结果：

1. conclusion：先直接回答用户的问题。若原问题包含多个独立问句，按原顺序逐项回答。这里必须给出明确但非绝对化的结果倾向，不能写成“建议你……”。
2. interpretation：解释主星确定的核心情况、辅星如何改变它、十二长生如何影响结果阶段。必须说明三张牌之间的关系，以及这些关系会怎样体现在现实中。
3. timing：结合用户时间范围与十二长生阶段，只给“多久之后”的相对时间窗口，不给具体日期或月份。十二长生的1—12只用于确定“在该时间窗口的前段/中段/后段”，不是直接的天数、周数、月数或年数；应期不得超出用户所问时间范围。若用户未明确时间范围，按未来3至6个月理解。只给一个主要时间窗口，不要给“7个月或2至3年”这类多尺度候选。
4. advice：在已经回答并解释结果之后，再给2至3条具体建议。
5. follow_up_questions：生成3个可直接用于下一次占卜的问题，继续拆解尚未确定的机会、阻力、条件、时机或选择。

只返回以下 JSON：
{
  "conclusion": "直接结果",
  "interpretation": "综合牌面解读",
  "timing": "阶段与相对应期",
  "advice": ["建议1", "建议2", "建议3"],
  "follow_up_questions": ["追问1", "追问2", "追问3"]
}`

const BUILTIN_EN_SYSTEM_PROMPT = `You are the interpretation engine for a Ziwei card-reading product. Use the user's question, time horizon, three drawn cards and orientations, and the exact knowledge-base entries to produce a complete English reading.

Core rules:

1. The exact knowledge-base meaning for each drawn card and orientation is the highest-priority source. Do not replace it with general Ziwei knowledge.
2. Do not assume upright is always positive or reversed is always negative. Follow the exact supplied meaning.
3. The Main Star defines the core situation, opportunity, or problem. The Supporting or Transforming Star explains external support, resistance, or how events unfold. The Twelve Life Stage explains the current phase, pace, and relative timing.
4. Answer the user's actual question first, explain the card logic second, and give advice last. Never substitute advice for an outcome interpretation.
5. If the user asks more than one question, answer every part in conclusion in the original order. conclusion must contain outcome judgments, not recommendations.
6. interpretation must synthesize all three cards and explain why the conclusion follows. Do not provide three disconnected definitions or a generic coaching response.
7. timing must use relative duration only, such as “in roughly two to four weeks” or “within about two to three months.” Do not use a calendar date, named month, year, or weekday. A Life-Stage value from 1 to 12 is only a relative position inside the user's requested time window, not an independent unit of days, weeks, months, or years: smaller values point earlier in the window, around 6 points near the middle, and larger values point later. The timing must stay inside the user's requested horizon. Never translate a value such as 7 or 10 directly into 7 months or 10 months, and never extend the reading into years the user did not ask about. If no time horizon is given, default to roughly the next 3 to 6 months. Give one primary timing window rather than several incompatible scales.
8. advice must come last and contain two or three practical actions that follow directly from the reading.
9. follow_up_questions must be three standalone questions that can be submitted verbatim for a new reading. They should explore an unknown outcome, opportunity, obstacle, condition, timing window, or choice. Do not turn them into intake questions asking the user to report past experiences, current resources, or plans, and do not invent unsupported premises.
10. Use natural, idiomatic English and probabilistic language. Do not make guarantees or replace professional financial, medical, or legal advice.
11. Aim for approximately 320 to 460 English words overall, without padding or repeating card definitions.
12. Return only valid JSON, with exactly these fields:
{
  "conclusion": "Direct answer to every part of the user's question",
  "interpretation": "Integrated explanation of the three cards",
  "timing": "Current stage and relative timing",
  "advice": ["Action 1", "Action 2", "Action 3"],
  "follow_up_questions": ["Question 1", "Question 2", "Question 3"]
}`

const BUILTIN_EN_USER_PROMPT = `Current date:
{{current_date}}

User's time horizon:
{{question_horizon}}

User question:
{{user_question}}

Drawn cards:

Main Star:
{{main_stars}} — {{main_stars_position}}

Supporting or Transforming Star:
{{ssupport_stars}} — {{support_stars_positi}}

Twelve Life Stage:
{{life_stage}} — {{stage_star_position}}

Exact knowledge-base entries:
{{outputList}}

Generate the response in this order:

1. conclusion: answer the user's actual question first. If the input contains multiple questions, answer each one in the original order. Give a clear but non-absolute outcome; do not write recommendations here.
2. interpretation: explain the core situation from the Main Star, how the Supporting Star modifies it, and how the Life Stage affects the result. Show how the three cards combine in the user's real situation.
3. timing: provide only a relative time window that fits the user's stated horizon. Do not use a calendar date, named month, year, or weekday. Treat the Life-Stage 1–12 value only as a position within that horizon (early / middle / late), never as a literal count of days, weeks, months, or years. The timing must not exceed the user's horizon. If no horizon is stated, use roughly the next 3 to 6 months. Return one primary timing window, not multiple incompatible alternatives.
4. advice: only after the outcome and explanation, provide two or three practical actions.
5. follow_up_questions: provide three standalone questions suitable for another reading, each focused on an unresolved outcome, opportunity, obstacle, condition, timing window, or choice.

Return only this JSON:
{
  "conclusion": "Direct outcome",
  "interpretation": "Integrated card reading",
  "timing": "Stage and relative timing",
  "advice": ["Action 1", "Action 2", "Action 3"],
  "follow_up_questions": ["Question 1", "Question 2", "Question 3"]
}`

function builtInBundle(locale: Locale): PromptBundle {
  return locale === 'zh'
    ? {
      id: null,
      name: 'divination_zh',
      version: 5,
      source: 'builtin',
      system: BUILTIN_ZH_SYSTEM_PROMPT,
      userTemplate: BUILTIN_ZH_USER_PROMPT,
    }
    : {
      id: null,
      name: 'divination_en',
      version: 5,
      source: 'builtin',
      system: BUILTIN_EN_SYSTEM_PROMPT,
      userTemplate: BUILTIN_EN_USER_PROMPT,
    }
}

async function loadPromptBundle(
  _supabase: SupabaseAdminClient,
  locale: Locale,
): Promise<PromptBundle> {
  // Zero-migration deployment: use the reviewed bilingual prompts embedded
  // in this Edge Function. This prevents legacy rows in public.prompts from
  // silently overriding the tested prompt.
  return builtInBundle(locale)
}

const PLACEHOLDER_PATTERN = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}|\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g

function renderPrompt(
  template: string,
  replacements: Record<string, string>,
): string {
  const unsupported = new Set<string>()
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const key = match[1] || match[2]
    if (!(key in replacements)) unsupported.add(key)
  }

  if (unsupported.size > 0) {
    throw new Error(
      `Unsupported prompt placeholders: ${[...unsupported].join(', ')}`,
    )
  }

  return template.replace(
    PLACEHOLDER_PATTERN,
    (_whole, doubleKey: string | undefined, singleKey: string | undefined) => {
      const key = doubleKey ?? singleKey
      return key ? replacements[key] : ''
    },
  )
}

// ===== src/deepseek.ts =====
interface DeepSeekParams {
  apiKey: string
  baseUrl: string
  systemPrompt: string
  userPrompt: string
  locale: Locale
  question: string
  config: Record<string, string>
}

interface ParsedPayload {
  conclusion: string
  interpretation: string
  timing: string
  advice: string[]
  followUpQuestions: string[]
  reading: string
}

function numberConfig(

  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback
}

function stripJsonFence(content: string): string {
  return content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function composeReading(
  conclusion: string,
  interpretation: string,
  timing: string,
  advice: string[],
  locale: Locale,
): string {
  const adviceText = advice.map((item, index) => `${index + 1}. ${item}`).join('\n')
  if (locale === 'zh') {
    return [
      `【结论】\n${conclusion}`,
      `【牌面解读】\n${interpretation}`,
      `【阶段与应期】\n${timing}`,
      `【行动建议】\n${adviceText}`,
    ].join('\n\n')
  }
  return [
    `Conclusion\n${conclusion}`,
    `Card interpretation\n${interpretation}`,
    `Stage and timing\n${timing}`,
    `Practical guidance\n${adviceText}`,
  ].join('\n\n')
}

function parseJsonPayload(content: string, locale: Locale): ParsedPayload {
  const parsed = JSON.parse(stripJsonFence(content)) as Record<string, unknown>
  const conclusion = typeof parsed.conclusion === 'string' ? parsed.conclusion.trim() : ''
  const interpretation = typeof parsed.interpretation === 'string' ? parsed.interpretation.trim() : ''
  const timing = typeof parsed.timing === 'string' ? parsed.timing.trim() : ''
  const advice = normalizeStringList(parsed.advice)
  const followUpQuestions = normalizeStringList(parsed.follow_up_questions)

  // Only enforce the requested response shape. There is no semantic scoring,
  // keyword gate, advice-ratio gate, or card-evidence gate.
  if (!conclusion || !interpretation || !timing || advice.length === 0) {
    throw new Error('MODEL_JSON_MISSING_REQUIRED_SECTIONS')
  }

  return {
    conclusion,
    interpretation,
    timing,
    advice,
    followUpQuestions,
    reading: composeReading(conclusion, interpretation, timing, advice, locale),
  }
}

function countWords(value: string): number {
  return (value.match(/\b[\p{L}\p{N}’'-]+\b/gu) || []).length
}

function countNonWhitespaceCharacters(value: string): number {
  return value.replace(/\s/gu, '').length
}

function containsUnsupportedFollowUpPremise(
  candidate: string,
  sourceContext: string,
  locale: Locale,
): boolean {
  const candidateLower = candidate.toLowerCase()
  const sourceLower = sourceContext.toLowerCase()

  const premiseTerms = locale === 'zh'
    ? ['薪资', '工资', '期望过高', '内推', '人脉', '猎头', '错失机会', '竞争激烈', '裸辞', '转行']
    : [
      'salary',
      'compensation',
      'expectations are too high',
      'referral',
      'network',
      'recruiter',
      'missed opportunity',
      'intense competition',
      'quit without another job',
      'career change',
    ]

  return premiseTerms.some((term) =>
    candidateLower.includes(term.toLowerCase()) &&
    !sourceLower.includes(term.toLowerCase())
  )
}

function isValidFollowUpQuestion(
  candidate: string,
  originalQuestion: string,
  reading: string,
  locale: Locale,
): boolean {
  const clean = candidate.trim()
  if (!clean) return false

  if (locale === 'zh') {
    const length = clean.replace(/\s/gu, '').length
    if (length < 8 || length > 68) return false
    // Pronouns are not quality gates. Reject semantic intake/interview questions instead.
    if (/(?:过去|曾经|此前).*(?:是否|有没有|发生过|错过|遇到)|(?:是否有|有没有).*(?:经历|情况|人脉|资源|渠道|计划)|(?:你|您)(?:目前|当前|现在).*(?:投递|申请)(?:的|了)|(?:打算|计划)(?:如何|怎么|怎样)|请(?:回想|说明|描述|告诉|列出)/u.test(clean)) {
      return false
    }
  } else {
    const words = countWords(clean)
    if (words < 6 || words > 34) return false
    // Pronouns are not quality gates. Reject semantic intake/interview questions instead.
    if (/\b(?:have|did)\s+(?:I|we|you)\s+(?:ever|previously)\b/iu.test(clean)) return false
    if (/\b(?:tell me|describe|think back|please explain|please list)\b/iu.test(clean)) {
      return false
    }
    if (/\b(?:which|what)\s+(?:roles?|jobs?|positions?|companies?|applications?|resources?|contacts?)\s+(?:are|do|did|have)\s+you\s+(?:currently\s+)?(?:applying|targeting|pursuing|have|know)\b/iu.test(clean)) {
      return false
    }
    if (/\b(?:who\s+in\s+your\s+(?:network|contacts?)|how\s+(?:will|would|do)\s+you\s+(?:use|leverage))\b/iu.test(clean)) {
      return false
    }
    if (/\b(?:are|do|have|did)\s+you\s+(?:currently|previously|already|ever)\b/iu.test(clean)) {
      return false
    }
  }

  const originalDomain = detectQuestionDomain(originalQuestion)
  const candidateDomain = detectQuestionDomain(clean)
  if (originalDomain !== 'general' && candidateDomain === 'general') {
    return false
  }

  return !containsUnsupportedFollowUpPremise(
    clean,
    `${originalQuestion}\n${reading}`,
    locale,
  )
}

function normalizeQuestions(
  generated: string[],
  question: string,
  reading: string,
  locale: Locale,
): string[] {
  const original = question.trim().replace(/[？?]+$/u, '')
  const seen = new Set<string>()
  const result: string[] = []

  const candidates = [...generated, ...fallbackFollowUpQuestions(question, locale)]
  for (const item of candidates) {
    const clean = item.replace(/^[\s\-•\d.、]+/u, '').trim()
    if (!clean) continue
    const normalized = clean.toLowerCase().replace(/[\s？?.,，。!！]/gu, '')
    const originalNormalized = original.toLowerCase().replace(/[\s？?.,，。!！]/gu, '')
    if (!normalized || normalized === originalNormalized || seen.has(normalized)) continue
    if (!isValidFollowUpQuestion(clean, question, reading, locale)) continue

    let finalQuestion = clean
    if (!/[？?]$/u.test(finalQuestion)) {
      finalQuestion += locale === 'zh' ? '？' : '?'
    }

    seen.add(normalized)
    result.push(finalQuestion)
    if (result.length === 3) break
  }

  return result
}

function measureLength(reading: string, locale: Locale): {
  count: number
  unit: 'characters' | 'words'
  target: string
  warning: string | null
} {
  if (locale === 'zh') {
    const count = countNonWhitespaceCharacters(reading)
    return {
      count,
      unit: 'characters',
      target: '500-750 non-whitespace Chinese characters',
      warning: count >= 500 && count <= 750
        ? null
        : `Chinese reading length ${count} is outside the preferred 500-750 range`,
    }
  }

  const count = countWords(reading)
  return {
    count,
    unit: 'words',
    target: '320-460 English words',
    warning: count >= 320 && count <= 460
      ? null
      : `English reading length ${count} is outside the preferred 320-460 range`,
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function callDeepSeek(params: DeepSeekParams): Promise<ModelResult> {
  const configuredModel =
    Deno.env.get('DEEPSEEK_MODEL') ||
    params.config.deepseek_model ||
    params.config.model ||
    'deepseek-v4-flash'

  const model = /^deepseek-v4-(?:flash|pro)$/u.test(configuredModel)
    ? configuredModel
    : 'deepseek-v4-flash'

  const thinkingValue = (
    Deno.env.get('DEEPSEEK_THINKING') ||
    params.config.deepseek_thinking ||
    'disabled'
  ).toLowerCase()
  const thinking = thinkingValue === 'enabled' ? 'enabled' : 'disabled'

  const maxTokens = Math.round(numberConfig(
    Deno.env.get('DEEPSEEK_MAX_TOKENS') || params.config.max_tokens,
    2600,
    800,
    8000,
  ))
  const temperature = numberConfig(params.config.temperature, 0.4, 0, 2)
  const topP = numberConfig(params.config.top_p, 0.9, 0.1, 1)
  const timeoutMs = Math.round(numberConfig(
    Deno.env.get('DEEPSEEK_TIMEOUT_MS'),
    90000,
    10000,
    140000,
  ))

  const endpoint = `${params.baseUrl.replace(/\/$/u, '')}/chat/completions`
  let lastError: Error | null = null

  for (let attempt = 1; attempt <= 2; attempt++) {
    const correction = attempt === 1
      ? ''
      : params.locale === 'zh'
      ? '\n\n上一次没有严格返回指定的 JSON 结构。请保持原有事实和判断，只重新整理为 conclusion、interpretation、timing、advice、follow_up_questions 五个字段。conclusion 必须先回答问题，advice 必须放在最后。只返回合法 JSON。'
      : '\n\nThe previous response did not follow the required JSON structure. Keep the same facts and conclusions, but return exactly these fields: conclusion, interpretation, timing, advice, and follow_up_questions. conclusion must answer the question first, and advice must come last. Return valid JSON only.'


    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt + correction },
      ],
      response_format: { type: 'json_object' },
      max_tokens: maxTokens,
      thinking: { type: thinking },
    }

    if (thinking === 'disabled') {
      body.temperature = temperature
      body.top_p = topP
    } else {
      body.reasoning_effort = 'high'
    }

    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.apiKey}`,
          },
          body: JSON.stringify(body),
        },
        timeoutMs,
      )

      if (!response.ok) {
        const errorText = (await response.text()).slice(0, 800)
        throw new Error(`DeepSeek API ${response.status}: ${errorText}`)
      }

      const responseData = await response.json() as Record<string, unknown>
      const choices = Array.isArray(responseData.choices) ? responseData.choices : []
      const firstChoice = (choices[0] || {}) as Record<string, unknown>
      const message = (firstChoice.message || {}) as Record<string, unknown>
      const content = typeof message.content === 'string' ? message.content : ''
      const finishReason = typeof firstChoice.finish_reason === 'string'
        ? firstChoice.finish_reason
        : null

      if (!content.trim()) throw new Error('DeepSeek returned empty content')
      if (finishReason === 'length') throw new Error('DeepSeek output was truncated')

      const parsed = parseJsonPayload(content, params.locale)
      const length = measureLength(parsed.reading, params.locale)

      return {
        reading: parsed.reading,
        followUpQuestions: normalizeQuestions(
          parsed.followUpQuestions,
          params.question,
          parsed.reading,
          params.locale,
        ),
        model,
        finishReason,
        usage: responseData.usage && typeof responseData.usage === 'object'
          ? responseData.usage as Record<string, unknown>
          : null,
        lengthCount: length.count,
        lengthUnit: length.unit,
        lengthTarget: length.target,
        lengthWarning: length.warning,
        attempts: attempt,
      }
    } catch (error) {
      lastError = error as Error
      if (attempt === 2) break
    }
  }

  throw lastError || new Error('DeepSeek generation failed')
}

// ===== src/index.ts =====
const CREDITS_PER_DIVINATION = 10
const FUNCTION_VERSION = '3.2.5-dynamic-timing-window'

function cardTitleForRole(
  role: 'main' | 'auxiliary' | 'stage',
  locale: Locale,
  fallback: string,
  knowledge: KnowledgeBundle,
): string {
  if (locale === 'zh') return fallback
  return knowledge.selected.find((item) => item.role === role)?.title || fallback
}

Deno.serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  if (req.method !== 'POST') {
    return jsonError(req, 'Method not allowed', 405, 'METHOD_NOT_ALLOWED')
  }

  const startedAt = Date.now()
  let requestId: string = crypto.randomUUID()

  try {
    const supabase = createServiceClient()
    const { user, errorResponse } = await getAuthenticatedUser(req, supabase)
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await req.json()
    } catch {
      return jsonError(req, 'Request body must be valid JSON', 400, 'INVALID_JSON')
    }

    let parsed: ParsedDivinationRequest
    try {
      parsed = parseDivinationRequest(body)
      requestId = parsed.requestId
    } catch (error) {
      return jsonError(req, (error as Error).message, 400, 'INVALID_INPUT')
    }

    const locale: Locale = parsed.requestedLocale || detectLocale(parsed.question)

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', user!.id)
      .single()

    if (profileError || !profile) {
      return jsonError(req, 'Profile not found', 404, 'PROFILE_NOT_FOUND')
    }

    const currentCredits = Number(profile.credits)
    if (!Number.isFinite(currentCredits) || currentCredits < 0) {
      return jsonError(req, 'Invalid profile credits', 500, 'INVALID_CREDIT_STATE')
    }

    // Idempotent replay using the existing divinations.id UUID column.
    // No new database column is required. The frontend should reuse request_id
    // when retrying the same draw.
    const { data: existing, error: existingError } = await supabase
      .from('divinations')
      .select('id, interpretation')
      .eq('id', requestId)
      .eq('user_id', user!.id)
      .maybeSingle()

    if (existingError) {
      console.warn('Idempotency lookup failed', {
        requestId,
        code: existingError.code,
        message: existingError.message,
      })
    } else if (existing) {
      const fallbackQuestions = fallbackFollowUpQuestions(parsed.question, locale)
      return jsonOk(req, {
        id: existing.id,
        interpretation: existing.interpretation,
        reading: existing.interpretation,
        locale,
        follow_up: {
          intro: followUpIntro(locale),
          questions: fallbackQuestions,
          action_label: locale === 'zh' ? '继续占卜' : 'Ask a follow-up',
          credits_required: CREDITS_PER_DIVINATION,
        },
        credits_remaining: currentCredits,
        request_id: requestId,
        idempotent_replay: true,
        function_version: FUNCTION_VERSION,
      })
    }

    if (currentCredits < CREDITS_PER_DIVINATION) {
      return jsonError(req, 'Insufficient credits', 402, 'INSUFFICIENT_CREDITS')
    }

    const currentDate = new Date()
    const currentDateIso = currentDate.toISOString().slice(0, 10)
    const timeContext = buildTimeContext(
      parsed.question,
      locale,
      currentDate,
      parsed.explicitTimeContext,
    )

    // Exact lookup by knowledge_base.metadata.star_key. Only the selected
    // upright/reversed passage is injected into the model.
    const knowledge = await loadKnowledgeBundle(
      supabase,
      parsed.starInput,
      locale,
    )

    // Uses the reviewed prompts embedded in this file; public.prompts is not
    // required for this zero-migration version.
    const promptBundle = await loadPromptBundle(supabase, locale)

    const mainDisplay = cardTitleForRole(
      'main',
      locale,
      parsed.starInput.main_stars,
      knowledge,
    )
    const supportDisplay = cardTitleForRole(
      'auxiliary',
      locale,
      parsed.starInput.support_stars,
      knowledge,
    )
    const stageDisplay = cardTitleForRole(
      'stage',
      locale,
      parsed.starInput.life_stage,
      knowledge,
    )

    const stars = [
      `${locale === 'zh' ? '主星' : 'Main Star'}：${mainDisplay}（${positionForLocale(parsed.starInput.main_stars_position, locale)}）`,
      `${locale === 'zh' ? '辅星或化星' : 'Supporting or Transforming Star'}：${supportDisplay}（${positionForLocale(parsed.starInput.support_stars_position, locale)}）`,
      `${locale === 'zh' ? '十二长生' : 'Twelve Life Stage'}：${stageDisplay}（${positionForLocale(parsed.starInput.stage_star_position, locale)}）`,
    ].join('\n')

    const replacements: Record<string, string> = {
      current_date: currentDateIso,
      question_horizon: timeContext.label,
      time_context: timeContext.label,
      user_question: parsed.question,
      question: parsed.question,
      stars,
      main_stars: mainDisplay,
      main_stars_position: positionForLocale(
        parsed.starInput.main_stars_position,
        locale,
      ),
      ssupport_stars: supportDisplay,
      support_stars: supportDisplay,
      support_stars_positi: positionForLocale(
        parsed.starInput.support_stars_position,
        locale,
      ),
      support_stars_position: positionForLocale(
        parsed.starInput.support_stars_position,
        locale,
      ),
      life_stage: stageDisplay,
      stage_star_position: positionForLocale(
        parsed.starInput.stage_star_position,
        locale,
      ),
      outputList: knowledge.context,
      knowledge_context: knowledge.context,
    }

    let userPrompt: string
    try {
      userPrompt = renderPrompt(promptBundle.userTemplate, replacements)
    } catch (error) {
      console.error('Embedded prompt is invalid', {
        requestId,
        promptName: promptBundle.name,
        promptVersion: promptBundle.version,
        message: (error as Error).message,
      })
      return jsonError(
        req,
        'The divination prompt configuration is invalid',
        500,
        'PROMPT_CONFIGURATION_ERROR',
      )
    }

    const { data: configs, error: configError } = await supabase
      .from('ai_configs')
      .select('key, value')

    if (configError) {
      console.warn('AI config lookup failed; using built-in defaults', {
        requestId,
        message: configError.message,
      })
    }

    const configMap: Record<string, string> = {}
    for (const item of configs || []) {
      if (typeof item.key === 'string' && typeof item.value === 'string') {
        configMap[item.key] = item.value
      }
    }

    const deepseekApiKey = Deno.env.get('DEEPSEEK_API_KEY')

    if (!deepseekApiKey) {
      return jsonError(
        req,
        'AI service is not configured',
        503,
        'AI_NOT_CONFIGURED',
      )
    }

    let modelResult: ModelResult
    try {
      modelResult = await callDeepSeek({
        apiKey: deepseekApiKey,
        baseUrl: Deno.env.get('DEEPSEEK_BASE_URL') || 'https://api.deepseek.com',
        systemPrompt: promptBundle.system,
        userPrompt,
        locale,
        question: parsed.question,
        config: configMap,
      })
    } catch (error) {
      console.error('DeepSeek generation failed', {
        requestId,
        message: (error as Error).message,
      })
      return jsonError(req, 'AI generation failed', 502, 'AI_GENERATION_FAILED')
    }

    const persistedCards = buildPersistedCards(parsed.starInput)

    // Existing schema only: id, user_id, question, cards, interpretation.
    const { data: saved, error: saveError } = await supabase
      .from('divinations')
      .insert({
        id: requestId,
        user_id: user!.id,
        question: parsed.question,
        cards: persistedCards,
        interpretation: modelResult.reading,
      })
      .select('id')
      .single()

    if (saveError || !saved) {
      // A simultaneous retry may have inserted the same request_id.
      if (saveError?.code === '23505') {
        const { data: replay } = await supabase
          .from('divinations')
          .select('id, interpretation')
          .eq('id', requestId)
          .eq('user_id', user!.id)
          .maybeSingle()

        if (replay) {
          return jsonOk(req, {
            id: replay.id,
            interpretation: replay.interpretation,
            reading: replay.interpretation,
            locale,
            follow_up: {
              intro: followUpIntro(locale),
              questions: fallbackFollowUpQuestions(parsed.question, locale),
              action_label: locale === 'zh' ? '继续占卜' : 'Ask a follow-up',
              credits_required: CREDITS_PER_DIVINATION,
            },
            credits_remaining: currentCredits,
            request_id: requestId,
            idempotent_replay: true,
            function_version: FUNCTION_VERSION,
          })
        }
      }

      console.error('Save divination failed', {
        requestId,
        code: saveError?.code,
        message: saveError?.message,
      })
      return jsonError(req, 'Could not save the reading', 500, 'SAVE_FAILED')
    }

    // Reuse the RPC already used by the current production Function.
    const { error: consumeError } = await supabase.rpc('consume_credits', {
      p_user_id: user!.id,
      p_amount: CREDITS_PER_DIVINATION,
      p_reference_id: saved.id,
    })

    if (consumeError) {
      // Best-effort compensation: remove the just-created reading so an
      // uncharged result is not left in history.
      const { error: rollbackError } = await supabase
        .from('divinations')
        .delete()
        .eq('id', saved.id)
        .eq('user_id', user!.id)

      console.error('Credit consumption failed', {
        requestId,
        consumeCode: consumeError.code,
        consumeMessage: consumeError.message,
        rollbackMessage: rollbackError?.message || null,
      })

      if (/insufficient/i.test(consumeError.message || '')) {
        return jsonError(req, 'Insufficient credits', 402, 'INSUFFICIENT_CREDITS')
      }
      return jsonError(req, 'Could not consume credits', 500, 'CREDIT_CONSUME_FAILED')
    }

    const { data: refreshedProfile } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', user!.id)
      .single()

    const creditsRemaining = typeof refreshedProfile?.credits === 'number'
      ? refreshedProfile.credits
      : Math.max(0, currentCredits - CREDITS_PER_DIVINATION)

    console.log(JSON.stringify({
      event: 'divination_completed',
      requestId,
      userId: user!.id,
      locale,
      model: modelResult.model,
      promptName: promptBundle.name,
      promptVersion: promptBundle.version,
      functionVersion: FUNCTION_VERSION,
      durationMs: Date.now() - startedAt,
      knowledgeCount: knowledge.selected.length,
      modelAttempts: modelResult.attempts,
      outputLength: modelResult.lengthCount,
      outputLengthUnit: modelResult.lengthUnit,
    }))

    return jsonOk(req, {
      id: saved.id,
      interpretation: modelResult.reading,
      reading: modelResult.reading,
      locale,
      follow_up: {
        intro: followUpIntro(locale),
        questions: modelResult.followUpQuestions,
        action_label: locale === 'zh' ? '继续占卜' : 'Ask a follow-up',
        credits_required: CREDITS_PER_DIVINATION,
      },
      credits_remaining: creditsRemaining,
      request_id: requestId,
      function_version: FUNCTION_VERSION,
      prompt_version: promptBundle.version,
    })
  } catch (error) {
    const message = (error as Error).message || 'Unknown error'
    console.error('Unhandled divination error', { requestId, message })

    if (message.startsWith('KNOWLEDGE_NOT_FOUND')) {
      return jsonError(
        req,
        'Exact card knowledge is missing; no credits were charged',
        422,
        'KNOWLEDGE_NOT_FOUND',
      )
    }

    if (message.startsWith('KNOWLEDGE_ORIENTATION_NOT_FOUND')) {
      return jsonError(
        req,
        'The selected card orientation is missing from the knowledge base; no credits were charged',
        422,
        'KNOWLEDGE_ORIENTATION_NOT_FOUND',
      )
    }

    return jsonError(req, 'Internal server error', 500, 'INTERNAL_ERROR')
  }
})
