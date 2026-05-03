import { Hono } from 'npm:hono';
import { cors } from 'npm:hono/cors';
import { logger } from 'npm:hono/logger';
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';
import * as admin from './admin.tsx';
import { drawDivinationCards } from './cards.tsx';
import { getChineseAlmanac } from './almanac.tsx';
import { getDailyBlessing } from './blessings.tsx';

const app = new Hono();

// Middleware
app.use('*', cors());
app.use('*', logger(console.log));

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

// Card data
const CARDS = [
  { id: 'emperor', nameZh: '紫微星', nameEn: 'Emperor Star', descriptionZh: '帝星坐命，尊贵之象，主权威与领导', descriptionEn: 'Imperial star, symbolizes nobility, authority and leadership', element: '土' },
  { id: 'general', nameZh: '天机星', nameEn: 'General Star', descriptionZh: '智慧之星，善谋略，主聪明与机变', descriptionEn: 'Wisdom star, good at planning, intelligence and adaptability', element: '木' },
  { id: 'treasury', nameZh: '太阳星', nameEn: 'Sun Star', descriptionZh: '光明之星，主贵人与名声', descriptionEn: 'Light star, symbolizes benefactors and reputation', element: '火' },
  { id: 'scholar', nameZh: '武曲星', nameEn: 'Scholar Star', descriptionZh: '财帛之星，主财富与刚毅', descriptionEn: 'Wealth star, symbolizes fortune and perseverance', element: '金' },
  { id: 'minister', nameZh: '天同星', nameEn: 'Minister Star', descriptionZh: '福德之星，主平和与享福', descriptionEn: 'Blessing star, symbolizes peace and enjoyment', element: '水' },
  { id: 'assistant', nameZh: '廉贞星', nameEn: 'Assistant Star', descriptionZh: '囚星化吉，主才华与魅力', descriptionEn: 'Talent star, symbolizes capability and charm', element: '火' },
  { id: 'messenger', nameZh: '天府星', nameEn: 'Messenger Star', descriptionZh: '财库之星，主安定与储蓄', descriptionEn: 'Treasury star, symbolizes stability and savings', element: '土' },
  { id: 'wealth', nameZh: '太阴星', nameEn: 'Moon Star', descriptionZh: '财帛之星，主柔和与计划', descriptionEn: 'Wealth star, symbolizes gentleness and planning', element: '水' },
  { id: 'blessing', nameZh: '贪狼星', nameEn: 'Blessing Star', descriptionZh: '桃花之星，主欲望与交际', descriptionEn: 'Romance star, symbolizes desire and social skills', element: '木' },
  { id: 'power', nameZh: '巨门星', nameEn: 'Power Star', descriptionZh: '口舌之星，主口才与是非', descriptionEn: 'Speech star, symbolizes eloquence and disputes', element: '水' },
  { id: 'fame', nameZh: '天相星', nameEn: 'Fame Star', descriptionZh: '印星化权，主管理与辅佐', descriptionEn: 'Seal star, symbolizes management and assistance', element: '水' },
  { id: 'longevity', nameZh: '天梁星', nameEn: 'Longevity Star', descriptionZh: '荫星化寿，主庇护与解厄', descriptionEn: 'Protection star, symbolizes shelter and resolution', element: '土' },
  { id: 'career', nameZh: '七杀星', nameEn: 'Career Star', descriptionZh: '将星化权，主冲劲与开创', descriptionEn: 'General star, symbolizes momentum and pioneering', element: '金' },
  { id: 'relationship', nameZh: '破军星', nameEn: 'Relationship Star', descriptionZh: '耗星化权，主变动与改革', descriptionEn: 'Change star, symbolizes transformation and reform', element: '水' },
];

// Utility function to get random cards
function getRandomCards(count: number) {
  const shuffled = [...CARDS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

// User signup
app.post('/make-server-e7cf20d0/signup', async (c) => {
  try {
    const { email, password, name } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400);
    }

    // Create user with Supabase Auth
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name: name || '' },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true,
    });

    if (error) {
      console.error('Signup error:', error);
      return c.json({ error: error.message }, 400);
    }

    // Initialize user profile in KV store with starting points
    await kv.set(`user:${data.user.id}:profile`, {
      id: data.user.id,
      email,
      name: name || '',
      points: 100, // Starting points
      createdAt: new Date().toISOString(),
    });

    return c.json({ 
      success: true, 
      user: { id: data.user.id, email } 
    });
  } catch (error: any) {
    console.error('Signup error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get user profile
app.get('/make-server-e7cf20d0/user/profile', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);

    if (!user?.id || error) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    let profile = await kv.get(`user:${user.id}:profile`);

    // Initialize profile if it doesn't exist
    if (!profile) {
      profile = {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name || '',
        points: 100,
        createdAt: new Date().toISOString(),
      };
      await kv.set(`user:${user.id}:profile`, profile);
    }

    return c.json(profile);
  } catch (error: any) {
    console.error('Profile fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Draw cards and perform divination with RAG
app.post('/make-server-e7cf20d0/divination/draw', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);

    if (!user?.id || error) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { question, language } = await c.req.json();

    if (!question) {
      return c.json({ error: 'Question is required' }, 400);
    }

    // Get user profile
    const profile = await kv.get(`user:${user.id}:profile`);
    
    if (!profile || profile.points < 10) {
      return c.json({ error: 'Insufficient points' }, 400);
    }

    // Deduct points
    profile.points -= 10;
    await kv.set(`user:${user.id}:profile`, profile);

    // Draw cards using the new card system
    const drawnCards = drawDivinationCards();
    
    // Get card knowledge from RAG
    const mainKnowledge = await admin.getCardKnowledgeByCard(drawnCards.mainStar.id, drawnCards.mainStar.reversed);
    const auxKnowledge = await admin.getCardKnowledgeByCard(drawnCards.auxiliaryStar.id, drawnCards.auxiliaryStar.reversed);
    const stageKnowledge = await admin.getCardKnowledgeByCard(drawnCards.twelveStage.id, drawnCards.twelveStage.reversed);

    // Get active prompt
    const activePrompt = await admin.getActivePrompt();

    // Generate divination result using RAG
    const result = await generateDivinationResultWithRAG(
      question,
      drawnCards,
      { main: mainKnowledge, auxiliary: auxKnowledge, stage: stageKnowledge },
      activePrompt,
      language || 'zh'
    );

    // Save to history
    const historyKey = `user:${user.id}:history:${Date.now()}`;
    await kv.set(historyKey, {
      question,
      cards: {
        mainStar: { ...drawnCards.mainStar, name: drawnCards.mainStar.name },
        auxiliaryStar: { ...drawnCards.auxiliaryStar, name: drawnCards.auxiliaryStar.name },
        twelveStage: { ...drawnCards.twelveStage, name: drawnCards.twelveStage.name },
      },
      result,
      timestamp: new Date().toISOString(),
    });

    return c.json({
      cards: {
        mainStar: drawnCards.mainStar,
        auxiliaryStar: drawnCards.auxiliaryStar,
        twelveStage: drawnCards.twelveStage,
      },
      result,
      remainingPoints: profile.points,
    });
  } catch (error: any) {
    console.error('Divination error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get divination history
app.get('/make-server-e7cf20d0/divination/history', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);

    if (!user?.id || error) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const historyRecords = await kv.getByPrefix(`user:${user.id}:history:`);
    
    // Sort by timestamp (newest first)
    const sortedHistory = historyRecords.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return c.json({ history: sortedHistory.slice(0, 50) }); // Return last 50 records
  } catch (error: any) {
    console.error('History fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Daily fortune
app.get('/make-server-e7cf20d0/daily/fortune', async (c) => {
  try {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const fortuneKey = `daily:fortune:${todayStr}`;
    
    let fortune = await kv.get(fortuneKey);
    
    if (!fortune) {
      // Generate fortune based on Chinese Almanac
      const almanac = getChineseAlmanac(today, 'zh');
      const almanacEn = getChineseAlmanac(today, 'en');
      
      fortune = {
        date: todayStr,
        ganZhi: almanac.ganZhi,
        ganZhiEn: almanacEn.ganZhi,
        zodiac: almanac.zodiac,
        zodiacEn: almanacEn.zodiac,
        lunar: almanac.lunar,
        lunarEn: almanacEn.lunar,
        
        // Summary message
        message: almanac.summary,
        messageEn: almanacEn.summary,
        
        // Auspicious and inauspicious activities
        auspicious: almanac.auspicious,
        auspiciousEn: almanacEn.auspicious,
        inauspicious: almanac.inauspicious,
        inauspiciousEn: almanacEn.inauspicious,
        
        // God directions
        wealthGod: almanac.wealthGod,
        wealthGodEn: almanacEn.wealthGod,
        joyGod: almanac.joyGod,
        joyGodEn: almanacEn.joyGod,
        blessingGod: almanac.blessingGod,
        blessingGodEn: almanacEn.blessingGod,
        
        // Conflict
        conflict: almanac.conflict,
        conflictEn: almanacEn.conflict,
        sha: almanac.sha,
        shaEn: almanacEn.sha,
        
        // Hourly fortune
        hourlyFortune: almanac.hourlyFortune,
        hourlyFortuneEn: almanacEn.hourlyFortune,
      };
      
      await kv.set(fortuneKey, fortune);
    }
    
    return c.json(fortune);
  } catch (error: any) {
    console.error('Daily fortune error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Draw daily card
app.post('/make-server-e7cf20d0/daily/draw', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);

    if (!user?.id || error) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { language } = await c.req.json();
    const today = new Date().toISOString().split('T')[0];
    const dailyDrawKey = `user:${user.id}:daily:${today}`;
    
    // Check if already drawn today
    const alreadyDrawn = await kv.get(dailyDrawKey);
    
    if (alreadyDrawn) {
      return c.json({ 
        error: 'Already drawn today',
        message: language === 'zh' ? alreadyDrawn.messageZh : alreadyDrawn.messageEn,
        messageZh: alreadyDrawn.messageZh,
        messageEn: alreadyDrawn.messageEn,
      }, 400);
    }

    // Get daily blessing (same blessing for the same day)
    const todayDate = new Date();
    const blessingZh = getDailyBlessing(todayDate, 'zh');
    const blessingEn = getDailyBlessing(todayDate, 'en');
    
    // Save daily draw
    await kv.set(dailyDrawKey, {
      messageZh: blessingZh,
      messageEn: blessingEn,
      timestamp: new Date().toISOString(),
    });

    return c.json({ 
      message: language === 'zh' ? blessingZh : blessingEn,
      messageZh: blessingZh,
      messageEn: blessingEn,
    });
  } catch (error: any) {
    console.error('Daily draw error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get example cases
app.get('/make-server-e7cf20d0/examples', async (c) => {
  try {
    const examples = [
      {
        question: '今年是否适合跳槽？',
        questionEn: 'Is this year suitable for changing jobs?',
        result: '抽到紫微、天府、武曲三星，预示事业运势强劲。紫微主权威领导，天府主安定财库，武曲主财富刚毅。综合来看，今年确实适合寻求更高的职位，但需要确保新机会的稳定性。建议在春夏之交行动，此时星象最为有利。',
        resultEn: 'Drew Emperor, Treasury, and Scholar stars, indicating strong career fortune. Emperor symbolizes authority, Treasury stability, and Scholar wealth. Overall, this year is suitable for seeking higher positions, but ensure the stability of new opportunities.',
        feedback: '⭐⭐⭐⭐⭐',
      },
      {
        question: '何时能遇到真命天子？',
        questionEn: 'When will I meet my soulmate?',
        result: '太阴、贪狼、天相三星显示桃花运旺盛。太阴主柔和感情，贪狼主桃花交际，天相主正缘姻缘。预计在今年秋季，通过朋友介绍或社交活动中将有机会遇到合适的对象。建议多参加聚会，保持开放心态。',
        resultEn: 'Moon, Blessing, and Fame stars indicate strong romance luck. The moon represents gentle emotions, Blessing social connections, and Fame proper relationships. Expected to meet someone suitable in autumn through friend introductions or social activities.',
        feedback: '⭐⭐⭐⭐⭐',
      },
      {
        question: '是否应该投资房产？',
        questionEn: 'Should I invest in real estate?',
        result: '天府、武曲、天相三星汇聚，财运稳健。天府代表财库稳定，武曲主财富累积，天相主管理辅助。当前星象显示投资房产时机尚可，但需要仔细评估地段和价格。建议选择成熟区域的优质物业，长期持有为佳。',
        resultEn: 'Treasury, Scholar, and Fame stars converge, indicating stable wealth. Treasury represents financial stability, Scholar wealth accumulation, and Fame management support. Current stars show real estate investment timing is acceptable, but carefully evaluate location and price.',
        feedback: '⭐⭐⭐⭐',
      },
    ];

    return c.json({ examples });
  } catch (error: any) {
    console.error('Examples fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get cases for user display (from admin configuration)
app.get('/make-server-e7cf20d0/cases', async (c) => {
  try {
    const language = c.req.query('language') || 'zh';
    
    // Get all cases from admin
    const allCases = await kv.getByPrefix('admin:case:');
    
    // Sort by displayOrder (or creation time if not set)
    const sortedCases = allCases.sort((a, b) => {
      const orderA = a.displayOrder ?? 9999;
      const orderB = b.displayOrder ?? 9999;
      if (orderA !== orderB) return orderA - orderB;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

    // Format for frontend
    const formattedCases = sortedCases.map((c) => ({
      id: c.id,
      question: language === 'zh' ? c.question : (c.questionEn || c.question),
      result: language === 'zh' ? c.result : (c.resultEn || c.result),
      feedback: c.feedback || '⭐⭐⭐⭐⭐',
      feedbackCount: parseInt(c.feedback?.match(/⭐/g)?.length || '5'),
      // Include both languages for detail view
      questionZh: c.question,
      questionEn: c.questionEn,
      resultZh: c.result,
      resultEn: c.resultEn,
    }));

    return c.json({ cases: formattedCases });
  } catch (error: any) {
    console.error('Cases fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Payment - Charge points
app.post('/make-server-e7cf20d0/payment/charge', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);

    if (!user?.id || error) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { packageId } = await c.req.json();

    const packages: Record<string, { points: number; bonus: number; price: number }> = {
      basic: { points: 100, bonus: 0, price: 9.99 },
      standard: { points: 300, bonus: 0, price: 24.99 },
      premium: { points: 600, bonus: 50, price: 49.99 },
      ultimate: { points: 1200, bonus: 200, price: 89.99 },
    };

    const selectedPackage = packages[packageId];
    
    if (!selectedPackage) {
      return c.json({ error: 'Invalid package' }, 400);
    }

    // In a real implementation, you would integrate with a payment gateway (Stripe, PayPal, etc.)
    // For demo purposes, we'll just add the points

    const profile = await kv.get(`user:${user.id}:profile`);
    
    if (!profile) {
      return c.json({ error: 'Profile not found' }, 404);
    }

    const totalPoints = selectedPackage.points + selectedPackage.bonus;
    profile.points = (profile.points || 0) + totalPoints;
    
    await kv.set(`user:${user.id}:profile`, profile);

    // Save transaction record
    const transactionKey = `user:${user.id}:transaction:${Date.now()}`;
    await kv.set(transactionKey, {
      packageId,
      points: selectedPackage.points,
      bonus: selectedPackage.bonus,
      total: totalPoints,
      price: selectedPackage.price,
      timestamp: new Date().toISOString(),
    });

    return c.json({ 
      success: true,
      pointsAdded: totalPoints,
      newBalance: profile.points,
    });
  } catch (error: any) {
    console.error('Payment error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Helper function to generate divination result
function generateDivinationResult(question: string, cards: any[]): string {
  // This is a simplified version. In production, you would call an AI API like OpenAI
  const cardDescriptions = cards.map(c => `${c.nameZh}（${c.descriptionZh}）`).join('、');
  
  const templates = [
    `针对您的问题"${question}"，抽到了${cardDescriptions}。\n\n从卡牌来看，${cards[0].nameZh}位居首位，表示${cards[0].descriptionZh}，这是当前情况的核心所在。${cards[1].nameZh}作为辅助，提示${cards[1].descriptionZh}，需要您特别关注。最后${cards[2].nameZh}显示${cards[2].descriptionZh}，这是事情的发展方向。\n\n综合三星来看，建议您保持积极态度，把握时机，顺应天时。`,
    
    `您询问"${question}"，命盘显示${cardDescriptions}三星会聚。\n\n${cards[0].nameZh}主导当前局势，${cards[0].descriptionZh}；${cards[1].nameZh}居中调和，${cards[1].descriptionZh}；${cards[2].nameZh}昭示未来，${cards[2].descriptionZh}。\n\n星象显示机缘已至，但需要您主动把握，方能成事。`,
  ];
  
  return templates[Math.floor(Math.random() * templates.length)];
}

// Admin API Routes
// Cases
app.get('/make-server-e7cf20d0/admin/cases', admin.getCases);
app.post('/make-server-e7cf20d0/admin/cases', admin.createCase);
app.put('/make-server-e7cf20d0/admin/cases/:id', (c) => admin.updateCase(c, c.req.param('id')));
app.delete('/make-server-e7cf20d0/admin/cases/:id', (c) => admin.deleteCase(c, c.req.param('id')));
app.post('/make-server-e7cf20d0/admin/cases/:id/reorder', (c) => admin.reorderCase(c, c.req.param('id')));

// Fortunes
app.get('/make-server-e7cf20d0/admin/fortunes', admin.getFortunes);
app.post('/make-server-e7cf20d0/admin/fortunes', admin.saveFortune);

// Users
app.get('/make-server-e7cf20d0/admin/users', admin.getUsers);
app.post('/make-server-e7cf20d0/admin/users/:id/points', (c) => admin.adjustUserPoints(c, c.req.param('id')));

// Card Knowledge
app.get('/make-server-e7cf20d0/admin/card-knowledge', admin.getCardKnowledge);
app.post('/make-server-e7cf20d0/admin/card-knowledge', admin.createCardKnowledge);
app.put('/make-server-e7cf20d0/admin/card-knowledge/:id', (c) => admin.updateCardKnowledge(c, c.req.param('id')));

// Prompts
app.get('/make-server-e7cf20d0/admin/prompts', admin.getPrompts);
app.post('/make-server-e7cf20d0/admin/prompts', admin.createPrompt);
app.put('/make-server-e7cf20d0/admin/prompts/:id', (c) => admin.updatePrompt(c, c.req.param('id')));
app.post('/make-server-e7cf20d0/admin/prompts/:id/activate', (c) => admin.activatePrompt(c, c.req.param('id')));

// Helper function to generate divination result with RAG
async function generateDivinationResultWithRAG(
  question: string,
  cards: any,
  knowledge: any,
  prompt: any,
  language: string
): Promise<string> {
  // Build knowledge context from RAG
  let knowledgeContext = '';
  
  if (knowledge.main) {
    const k = knowledge.main;
    knowledgeContext += `主星 ${k.cardName}${k.isReversed ? '（逆位）' : ''}：\n`;
    knowledgeContext += `- 基本含义：${k.meaningZh}\n`;
    if (k.careerZh) knowledgeContext += `- 事业：${k.careerZh}\n`;
    if (k.relationshipZh) knowledgeContext += `- 感情：${k.relationshipZh}\n`;
    if (k.wealthZh) knowledgeContext += `- 财运：${k.wealthZh}\n`;
    knowledgeContext += '\n';
  }

  if (knowledge.auxiliary) {
    const k = knowledge.auxiliary;
    knowledgeContext += `辅星 ${k.cardName}${k.isReversed ? '（逆位）' : ''}：\n`;
    knowledgeContext += `- 基本含义：${k.meaningZh}\n`;
    if (k.careerZh) knowledgeContext += `- 事业：${k.careerZh}\n`;
    if (k.relationshipZh) knowledgeContext += `- 感情：${k.relationshipZh}\n`;
    if (k.wealthZh) knowledgeContext += `- 财运：${k.wealthZh}\n`;
    knowledgeContext += '\n';
  }

  if (knowledge.stage) {
    const k = knowledge.stage;
    knowledgeContext += `十二长生 ${k.cardName}${k.isReversed ? '（逆位）' : ''}：\n`;
    knowledgeContext += `- 基本含义：${k.meaningZh}\n`;
    knowledgeContext += '\n';
  }

  // Use custom prompt template if available
  let resultText = '';
  
  if (prompt && prompt.promptZh) {
    // Replace variables in prompt template
    const promptTemplate = language === 'zh' ? prompt.promptZh : (prompt.promptEn || prompt.promptZh);
    resultText = promptTemplate
      .replace(/\{\{question\}\}/g, question)
      .replace(/\{\{mainStar\}\}/g, `${cards.mainStar.name}${cards.mainStar.reversed ? '（逆位）' : ''}`)
      .replace(/\{\{auxiliaryStar\}\}/g, `${cards.auxiliaryStar.name}${cards.auxiliaryStar.reversed ? '（逆位）' : ''}`)
      .replace(/\{\{stage\}\}/g, `${cards.twelveStage.name}${cards.twelveStage.reversed ? '（逆位）' : ''}`)
      .replace(/\{\{knowledge\}\}/g, knowledgeContext);
    
    // Note: In a real implementation, you would send this to an AI API (OpenAI, Anthropic, etc.)
    // For now, we'll use a template-based approach
    resultText += `\n\n综合来看，主星${cards.mainStar.name}代表当前核心状态，辅星${cards.auxiliaryStar.name}影响外部环境，十二长生${cards.twelveStage.name}指示发展方向。建议您综合考虑这三个方面，做出明智决策。`;
  } else {
    // Fallback to simple template if no custom prompt
    const mainName = `${cards.mainStar.name}${cards.mainStar.reversed ? '（逆位）' : ''}`;
    const auxName = `${cards.auxiliaryStar.name}${cards.auxiliaryStar.reversed ? '（逆位）' : ''}`;
    const stageName = `${cards.twelveStage.name}${cards.twelveStage.reversed ? '（逆位）' : ''}`;
    
    resultText = `针对您的问题"${question}"，抽到了主星${mainName}、辅星${auxName}、十二长生${stageName}。\n\n`;
    
    if (knowledgeContext) {
      resultText += `根据卡牌知识库：\n${knowledgeContext}\n`;
    }
    
    resultText += `从整体来看，主星${mainName}代表您当前的核心状况，辅星${auxName}反映外部环境的影响，而${stageName}则昭示事情的发展方向和最终结果。\n\n建议您综合考虑这三个维度，审时度势，把握机遇。`;
  }

  return resultText;
}

// Health check
app.get('/make-server-e7cf20d0/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

Deno.serve(app.fetch);