import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

interface StarInput {
  main_stars: string
  main_stars_position: string
  support_stars: string
  support_stars_position: string
  life_stage: string
  stage_star_position: string
}

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const supabase = createServiceClient()

    const { user, errorResponse } = await getAuthenticatedUser(req, supabase)
    if (errorResponse) return errorResponse

    const { question, starInput } = await req.json()

    if (!question || !starInput) {
      return jsonError('Invalid request: question and starInput required', 400)
    }

    const { main_stars, main_stars_position, support_stars, support_stars_position, life_stage, stage_star_position } = starInput as StarInput

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', user!.id)
      .single()

    if (profileError || !profile) {
      return jsonError('Profile not found', 404)
    }

    const CREDITS_PER_DIVINATION = 10
    if (profile.credits < CREDITS_PER_DIVINATION) {
      return jsonError('Insufficient credits', 402)
    }

    const { data: promptData } = await supabase
      .from('prompts')
      .select('content')
      .eq('is_active', true)
      .limit(1)
      .single()

    const defaultPrompt = `你是一位专业的紫微斗数占卜师，使用"三位一体叙事结构"进行解读。

## 三位一体叙事结构

用户抽取了三张卡牌，分别对应三个维度：

### 第一层 · 主星（The Core/Body）—— 定义"是什么/谁"
- 星曜：{main_stars}（{main_stars_position}）

### 第二层 · 辅星/化星（The Trend/Environment）—— 定义"怎么样"
- 星曜：{support_stars}（{support_stars_position}）

### 第三层 · 十二长生（The Stage/Quantity）—— 定义"在哪个阶段/有多少/多久"
- 阶段：{life_stage}（{stage_star_position}）

## 用户问题
{question}

## 解读要求

请基于以上三位一体结构，结合你对紫微斗数星曜含义的专业知识，提供完整解读：

1. **核心定性**（主星）：这件事/这个人的本质是什么？主星在该正逆位下代表什么能量？
2. **趋势修饰**（辅星/化星）：外部环境给予了怎样的助力或阻力？化星如何修饰主星能量？
3. **阶段量化**（十二长生）：当前处于事物发展的哪个阶段？量化指标是多少（1-12）？预计时间应期？
4. **综合建议**：针对用户的具体问题，给出可落地执行的行动指引。

请用温暖、专业的语气回答，语言简洁但富有洞察力。如主星为"空宫"则代表核心能量缺位，解读重心移至辅星与长生。`

    const systemPrompt = promptData?.content || defaultPrompt
    const userPrompt = systemPrompt
      .replace('{main_stars}', main_stars)
      .replace('{main_stars_position}', main_stars_position)
      .replace('{support_stars}', support_stars)
      .replace('{support_stars_position}', support_stars_position)
      .replace('{life_stage}', life_stage)
      .replace('{stage_star_position}', stage_star_position)
      .replace('{question}', question)

    const { data: configs } = await supabase.from('ai_configs').select('*')
    const configMap: Record<string, string> = {}
    configs?.forEach((c: { key: string; value: string }) => { configMap[c.key] = c.value })

    const deepseekApiKey = Deno.env.get('DEEPSEEK_API_KEY')
    if (!deepseekApiKey) {
      const interpretation = `根据您的三位一体卦象：

【主星】${main_stars}（${main_stars_position}）
【辅星】${support_stars}（${support_stars_position}）
【长生】${life_stage}（${stage_star_position}）

整体运势解读：
您的卦象显示事物正处于${life_stage}阶段。${main_stars}${main_stars_position === '正位' ? '能量充沛' : '能量受阻'}，${support_stars}作为趋势修饰${support_stars_position === '正位' ? '提供助力' : '带来挑战'}。

具体建议：
1. 关注${main_stars}所代表的核心领域
2. 利用${support_stars}的能量调整策略
3. ${life_stage}阶段适合${stage_star_position === '正位' ? '顺势而为' : '蛰伏等待'}

今日行动指引：顺应当前阶段节奏，把握关键时机。`

      const { data: saved } = await supabase
        .from('divinations')
        .insert({
          user_id: user!.id,
          question,
          cards: [`${main_stars}:${main_stars_position}`, `${support_stars}:${support_stars_position}`, `${life_stage}:${stage_star_position}`],
          interpretation,
        })
        .select()
        .single()

      const { error: consumeError } = await supabase.rpc('consume_credits', {
        p_user_id: user!.id,
        p_amount: CREDITS_PER_DIVINATION,
        p_reference_id: saved?.id || crypto.randomUUID(),
      })
      if (consumeError) throw consumeError

      return jsonOk({ id: saved?.id, interpretation })
    }

    const openAIResponse = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: '你是一位专业的紫微斗数占卜师，精通三位一体叙事结构（主星定性、辅星修饰、长生量化），用温暖且专业的方式为用户解读。' },
          { role: 'user', content: userPrompt },
        ],
        temperature: parseFloat(configMap.temperature || '0.7'),
        max_tokens: parseInt(configMap.max_tokens || '2000'),
        top_p: parseFloat(configMap.top_p || '0.95'),
      }),
    })

    const openAIData = await openAIResponse.json()
    const interpretation = openAIData.choices?.[0]?.message?.content || '解读生成中，请稍后再试。'

    const { data: saved, error: saveError } = await supabase
      .from('divinations')
      .insert({
        user_id: user!.id,
        question,
        cards: [`${main_stars}:${main_stars_position}`, `${support_stars}:${support_stars_position}`, `${life_stage}:${stage_star_position}`],
        interpretation,
      })
      .select()
      .single()

    if (saveError) {
      console.error('Save error:', saveError)
    }

    const { error: consumeError } = await supabase.rpc('consume_credits', {
      p_user_id: user!.id,
      p_amount: CREDITS_PER_DIVINATION,
      p_reference_id: saved?.id || crypto.randomUUID(),
    })
    if (consumeError) throw consumeError

    return jsonOk({ id: saved?.id, interpretation })
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
