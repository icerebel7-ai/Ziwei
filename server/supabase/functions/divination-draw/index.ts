import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // Create Supabase client with service role key
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get authorization header
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'No authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verify user
    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Parse request body
    const { question, cardIds } = await req.json()

    if (!question || !cardIds || cardIds.length !== 3) {
      return new Response(
        JSON.stringify({ error: 'Invalid request: question and 3 cardIds required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Check user credits
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: 'Profile not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const CREDITS_PER_DIVINATION = 10
    if (profile.credits < CREDITS_PER_DIVINATION) {
      return new Response(
        JSON.stringify({ error: 'Insufficient credits' }),
        { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get card data
    const { data: cards, error: cardsError } = await supabase
      .from('knowledge_base')
      .select('*')
      .ilike('title', '%' + cardIds.join('%') + '%')

    // Build card context
    const cardContext = cardIds.map((id: string) => {
      const cardNames: Record<string, { name: string; desc: string }> = {
        zixuan: { name: '紫微星', desc: '帝王之星，代表权威、尊贵与领导力' },
        tianji: { name: '天机星', desc: '智慧之星，象征聪明、谋略与智慧' },
        taiyang: { name: '太阳星', desc: '太阳之星，代表光明、温暖与公众事务' },
        wuqu: { name: '武曲星', desc: '刚毅之星，代表坚毅、勇敢与财利' },
        tiantong: { name: '天同星', desc: '福禄之星，象征快乐、满足与圆滑' },
        lianzhen: { name: '廉贞星', desc: '囚星，代表热情、争议与转变' },
        tianfu: { name: '天府星', desc: '府相之星，代表富足、安全与管理' },
        taiyin: { name: '太阴星', desc: '月亮之星，代表阴性、直觉与家宅事务' },
        tanlang: { name: '贪狼星', desc: '欲望之星，象征欲望、野心与社交' },
        jumen: { name: '巨门星', desc: '暗星，代表沟通、秘密与隐藏知识' },
        tianxiang: { name: '天相星', desc: '印星，代表服务、辅佐与调和' },
        tianliang: { name: '天梁星', desc: '荫星，代表庇护、监察与长寿' },
        qisha: { name: '七杀星', desc: '将星，代表挑战、破坏与激烈变动' },
        pojun: { name: '破军星', desc: '耗星，代表破坏、革新与更新' },
        wenchang: { name: '文昌星', desc: '文桂星，代表文学、教育与功名' },
        wenqu: { name: '文曲星', desc: '文魁星，代表艺术才华、口才与创造力' },
        zuofu: { name: '左辅星', desc: '助星，代表协助、辅佐与合作' },
        youbi: { name: '右弼星', desc: '护星，代表引导、护卫与文雅' },
        tiankui: { name: '天魁星', desc: '魁星，代表贵人相助、机遇与社会晋升' },
        tianyue: { name: '天钺星', desc: '钺星，代表精神保护、契约与约定' },
      }
      return cardNames[id] || { name: id, desc: '' }
    })

    // Get prompt template
    const { data: promptData } = await supabase
      .from('prompts')
      .select('content')
      .eq('is_active', true)
      .limit(1)
      .single()

    const defaultPrompt = `你是一位紫微斗数占卜大师。用户抽到了三张星曜卡牌，请结合用户的问题，为用户解读这三张卡牌的意义和相互关系。

星曜卡牌：
{stars}

用户问题：{question}

请提供一段详细的运势解读，包括：
1. 整体运势分析
2. 三张卡牌的组合含义
3. 针对用户问题的具体建议
4. 今日行动指引

请用温暖、专业的语气回答，语言简洁但富有洞察力。`

    const systemPrompt = promptData?.content || defaultPrompt
    const starsInfo = cardContext.map((c, i) => `${i + 1}. ${c.name}：${c.desc}`).join('\n')
    const userPrompt = systemPrompt
      .replace('{stars}', starsInfo)
      .replace('{question}', question)

    // Get AI config
    const { data: configs } = await supabase.from('ai_configs').select('*')
    const configMap: Record<string, string> = {}
    configs?.forEach(c => { configMap[c.key] = c.value })

    // Call DeepSeek API
    const deepseekApiKey = Deno.env.get('DEEPSEEK_API_KEY')
    if (!deepseekApiKey) {
      // Fallback for demo
      const interpretation = `根据您抽取的星曜来看：

${cardContext.map((c, i) => `【${i + 1}】${c.name} - ${c.desc}`).join('\n\n')}

整体运势解读：
您今日运势平稳，星曜组合显示有贵人相助的迹象。建议您在处理重要事务时多加思考，与人合作能够带来更好的结果。

具体建议：
1. 保持积极乐观的心态
2. 善于倾听他人的意见
3. 把握机遇，勇于尝试

今日行动指引：适合处理文书、沟通相关的事务。`

      // Save divination
      const { data: saved, error: saveError } = await supabase
        .from('divinations')
        .insert({
          user_id: user.id,
          question,
          cards: cardIds,
          interpretation,
        })
        .select()
        .single()

      // Deduct credits
      await supabase
        .from('profiles')
        .update({ credits: profile.credits - CREDITS_PER_DIVINATION })
        .eq('id', user.id)

      return new Response(
        JSON.stringify({
          id: saved?.id,
          interpretation,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Call DeepSeek API
    const openAIResponse = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: '你是一位专业的紫微斗数占卜师，用温暖、专业的方式为用户解读星曜卡牌的意义。' },
          { role: 'user', content: userPrompt },
        ],
        temperature: parseFloat(configMap.temperature || '0.7'),
        max_tokens: parseInt(configMap.max_tokens || '2000'),
        top_p: parseFloat(configMap.top_p || '0.95'),
      }),
    })

    const openAIData = await openAIResponse.json()
    const interpretation = openAIData.choices?.[0]?.message?.content || '解读生成中，请稍后再试。'

    // Save divination
    const { data: saved, error: saveError } = await supabase
      .from('divinations')
      .insert({
        user_id: user.id,
        question,
        cards: cardIds,
        interpretation,
      })
      .select()
      .single()

    if (saveError) {
      console.error('Save error:', saveError)
    }

    // Deduct credits
    await supabase
      .from('profiles')
      .update({ credits: profile.credits - CREDITS_PER_DIVINATION })
      .eq('id', user.id)

    return new Response(
      JSON.stringify({
        id: saved?.id,
        interpretation,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
