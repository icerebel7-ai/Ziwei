import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// ========== 天干地支历法计算 ==========

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
const ANIMALS_ZH = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']
const ANIMALS_EN = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']
const WEALTH_DIRS_ZH = ['东北', '东北', '正西', '正西', '正北', '正南', '正东', '正东', '正南', '正南']
const WEALTH_DIRS_EN = ['Northeast', 'Northeast', 'West', 'West', 'North', 'South', 'East', 'East', 'South', 'South']
const CLASH_DIRS_ZH = ['南', '东', '北', '西', '南', '东', '北', '西', '南', '东', '北', '西']
const CLASH_DIRS_EN = ['South', 'East', 'North', 'West', 'South', 'East', 'North', 'West', 'South', 'East', 'North', 'West']

const YI_POOL_ZH = [
  ['祈福', '出行', '签约', '求财', '纳财'],
  ['祭祀', '求医', '解除', '打扫', '沐浴'],
  ['祈福', '结婚', '修造', '纳财', '开光'],
  ['修缮', '栽种', '学习', '养生', '读书'],
  ['祈福', '出行', '开市', '交易', '纳财'],
  ['建造', '栽种', '修缮', '签约', '动工'],
  ['求医', '治病', '打扫', '整理', '沐浴'],
  ['祭祀', '收账', '纳财', '存储', '进货'],
  ['开业', '搬家', '交易', '纳财', '入宅'],
  ['储蓄', '收账', '纳财', '整理', '归档'],
  ['开市', '出行', '交易', '纳财', '签约'],
  ['安静', '收账', '整理', '打扫', '闭户'],
]

const YI_POOL_EN = [
  ['Pray', 'Travel', 'Sign contracts', 'Seek wealth', 'Receive money'],
  ['Worship', 'See doctor', 'Resolve issues', 'Clean', 'Bathe'],
  ['Pray', 'Marry', 'Renovate', 'Receive money', 'Consecrate'],
  ['Repair', 'Plant', 'Study', 'Wellness', 'Read'],
  ['Pray', 'Travel', 'Open shop', 'Trade', 'Receive money'],
  ['Build', 'Plant', 'Repair', 'Sign contracts', 'Start work'],
  ['See doctor', 'Heal', 'Clean', 'Organize', 'Bathe'],
  ['Worship', 'Collect debts', 'Receive money', 'Store', 'Restock'],
  ['Open business', 'Move', 'Trade', 'Receive money', 'Move in'],
  ['Save', 'Collect debts', 'Receive money', 'Organize', 'Archive'],
  ['Open shop', 'Travel', 'Trade', 'Receive money', 'Sign contracts'],
  ['Rest', 'Collect debts', 'Organize', 'Clean', 'Stay in'],
]

const JI_POOL_ZH = [
  ['动土', '破土', '安葬'],
  ['结婚', '远行', '搬家'],
  ['远行', '出海', '开仓'],
  ['祈福', '出行', '远行'],
  ['诉讼', '争执', '动土'],
  ['搬家', '远行', '出行'],
  ['结婚', '签约', '开市'],
  ['出行', '动土', '远行'],
  ['诉讼', '争执', '动土'],
  ['出行', '动工', '远行'],
  ['安葬', '动土', '破土'],
  ['开市', '出行', '远行'],
]

const JI_POOL_EN = [
  ['Dig ground', 'Break earth', 'Bury'],
  ['Marry', 'Long travel', 'Move'],
  ['Long travel', 'Go to sea', 'Open storage'],
  ['Pray', 'Travel', 'Long travel'],
  ['Lawsuit', 'Argue', 'Dig ground'],
  ['Move', 'Long travel', 'Travel'],
  ['Marry', 'Sign contracts', 'Open shop'],
  ['Travel', 'Dig ground', 'Long travel'],
  ['Lawsuit', 'Argue', 'Dig ground'],
  ['Travel', 'Start work', 'Long travel'],
  ['Bury', 'Dig ground', 'Break earth'],
  ['Open shop', 'Travel', 'Long travel'],
]

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December']

const STEMS_PINYIN = ['Jiǎ', 'Yǐ', 'Bǐng', 'Dīng', 'Wù', 'Jǐ', 'Gēng', 'Xīn', 'Rén', 'Guǐ']
const BRANCHES_PINYIN = ['Zǐ', 'Chǒu', 'Yín', 'Mǎo', 'Chén', 'Sì', 'Wǔ', 'Wèi', 'Shēn', 'Yǒu', 'Xū', 'Hài']

function getJulianDayNumber(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return day + Math.floor((153 * m + 2) / 5) + 365 * y +
    Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045
}

function getAlmanacData(year: number, month: number, day: number) {
  const jdn = getJulianDayNumber(year, month, day)
  const stemIdx = (jdn + 1) % 10
  const branchIdx = (jdn + 11) % 12
  const clashIdx = (branchIdx + 6) % 12
  const cycleIdx = branchIdx % 12

  return {
    zh: {
      date: `${year}年${month}月${day}日`,
      ganZhi: `${STEMS[stemIdx]}${BRANCHES[branchIdx]}日`,
      animal: ANIMALS_ZH[branchIdx],
      yi: YI_POOL_ZH[cycleIdx],
      ji: JI_POOL_ZH[cycleIdx],
      wealthDir: WEALTH_DIRS_ZH[stemIdx],
      clash: `冲${ANIMALS_ZH[clashIdx]}(${CLASH_DIRS_ZH[branchIdx]}方)`,
    },
    en: {
      date: `${MONTHS_EN[month - 1]} ${day}, ${year}`,
      ganZhi: `${STEMS_PINYIN[stemIdx]}-${BRANCHES_PINYIN[branchIdx]} Day`,
      animal: ANIMALS_EN[branchIdx],
      yi: YI_POOL_EN[cycleIdx],
      ji: JI_POOL_EN[cycleIdx],
      wealthDir: WEALTH_DIRS_EN[stemIdx],
      clash: `Clashes with ${ANIMALS_EN[clashIdx]} (${CLASH_DIRS_EN[branchIdx]})`,
    },
  }
}

// ========== 构造 Prompt（一次生成中英文） ==========

function buildPrompt(almanacZh: Record<string, unknown>): { system: string; user: string } {
  const system = `你是中国传统命理文化的翻译者。你的任务是把专业黄历信息翻译成普通人能听懂的日常建议。你需要同时输出中文版和英文版。`

  const user = `请把以下黄历信息翻译成生活化的今日运势，同时提供中文和英文两个版本。

【日期】${almanacZh.date}，${almanacZh.ganZhi}，生肖属${almanacZh.animal}
【宜】${(almanacZh.yi as string[]).join('、')}
【忌】${(almanacZh.ji as string[]).join('、')}
【财神方位】${almanacZh.wealthDir}
【冲煞】${almanacZh.clash}

要求：
1. 用日常语言，不要用命理术语
2. 告诉用户今天适合做什么、不适合做什么，给具体场景建议
3. 中文版150字以内，英文版100词以内
4. 语气温暖，像朋友聊天

请严格按以下JSON格式输出（不要输出其他内容）：
{"zh": "中文运势内容", "en": "English fortune content"}`

  return { system, user }
}

// ========== 主服务 ==========

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // 解析请求中的语言参数
    let lang = 'zh'
    try {
      const body = await req.json()
      if (body?.language === 'en') lang = 'en'
    } catch { /* no body, default zh */ }

    // 使用北京时间计算今天日期
    const now = new Date()
    const bjOffset = 8 * 60 * 60 * 1000
    const bjDate = new Date(now.getTime() + bjOffset)
    const year = bjDate.getUTCFullYear()
    const month = bjDate.getUTCMonth() + 1
    const day = bjDate.getUTCDate()
    const todayStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

    // 查缓存：今天是否已生成过（中英文一起缓存）
    const { data: cached } = await supabase
      .from('almanac_cache')
      .select('*')
      .eq('fortune_date', todayStr)
      .single()

    // 清理上一版可能残留的带语言后缀缓存
    await supabase.from('almanac_cache').delete().like('fortune_date', `${todayStr}_%`)

    if (cached) {
      let almanacData = cached.almanac_data
      let fortuneData = cached.fortune_text

      // fortune_text 列可能是 text 类型，存的 JSON 会以字符串返回
      if (typeof fortuneData === 'string') {
        try {
          const parsed = JSON.parse(fortuneData)
          if (parsed?.zh) fortuneData = parsed
        } catch { /* not JSON, truly old format */ }
      }
      if (typeof almanacData === 'string') {
        try {
          const parsed = JSON.parse(almanacData)
          if (parsed?.zh) almanacData = parsed
        } catch { /* not JSON */ }
      }

      // 新格式：fortune_text 是 {zh, en} 对象
      if (typeof fortuneData === 'object' && fortuneData?.zh) {
        const almanac = almanacData?.zh ? almanacData[lang] || almanacData['zh'] : almanacData
        const fortune = fortuneData[lang] || fortuneData['zh']
        return new Response(
          JSON.stringify({
            date: todayStr,
            almanac,
            fortune,
            cached: true,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // 旧格式缓存，删掉让它重新生成
      await supabase.from('almanac_cache').delete().eq('fortune_date', todayStr)
    }

    // 计算老黄历（生成中英文两套）
    const almanacBilingual = getAlmanacData(year, month, day)
    const { system, user } = buildPrompt(almanacBilingual.zh)

    // 调用 DeepSeek API，一次生成中英文运势
    const deepseekApiKey = Deno.env.get('DEEPSEEK_API_KEY')
    let fortuneBilingual: { zh: string; en: string }

    if (!deepseekApiKey) {
      fortuneBilingual = {
        zh: `今天${almanacBilingual.zh.ganZhi}，整体运势不错。适合${almanacBilingual.zh.yi.slice(0, 3).join('、')}，不太适合${almanacBilingual.zh.ji.slice(0, 2).join('、')}。财运方位在${almanacBilingual.zh.wealthDir}，出门办事往这个方向走会更顺利哦。`,
        en: `Today is ${almanacBilingual.en.ganZhi}. A good day for ${almanacBilingual.en.yi.slice(0, 3).join(', ')}. Better to avoid ${almanacBilingual.en.ji.slice(0, 2).join(', ')}. Wealth direction is ${almanacBilingual.en.wealthDir} — head that way for better luck!`,
      }
    } else {
      const resp = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${deepseekApiKey}`,
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          temperature: 0.8,
          max_tokens: 800,
        }),
      })

      const data = await resp.json()
      const raw = data.choices?.[0]?.message?.content || ''

      try {
        const jsonMatch = raw.match(/\{[\s\S]*\}/)
        fortuneBilingual = jsonMatch ? JSON.parse(jsonMatch[0]) : null
        if (!fortuneBilingual?.zh || !fortuneBilingual?.en) throw new Error('invalid')
      } catch {
        fortuneBilingual = {
          zh: raw || `今天适合${almanacBilingual.zh.yi.slice(0, 2).join('、')}，记得保持好心情！`,
          en: `Today is great for ${almanacBilingual.en.yi.slice(0, 2).join(' and ')}. Keep a positive mindset!`,
        }
      }
    }

    // 写入缓存（中英文一起存）
    await supabase.from('almanac_cache').insert({
      fortune_date: todayStr,
      almanac_data: almanacBilingual,
      fortune_text: fortuneBilingual,
    })

    return new Response(
      JSON.stringify({
        date: todayStr,
        almanac: almanacBilingual[lang as 'zh' | 'en'],
        fortune: fortuneBilingual[lang as 'zh' | 'en'],
        cached: false,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('daily-almanac error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
