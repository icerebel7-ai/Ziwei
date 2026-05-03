// 默认的卡牌知识库初始化数据
// 运营人员可以在后台界面中修改这些内容

export const DEFAULT_CARD_KNOWLEDGE = [
  // 主星示例
  {
    cardId: 'ziwei',
    cardName: '紫微',
    cardNameEn: 'Emperor',
    cardType: 'main',
    isReversed: false,
    meaningZh: '紫微星为北斗帝星，象征尊贵、权威与领导。紫微坐命之人天生具有领导才能，做事有条理，善于统筹规划。性格稳重大方，追求完美，具有强烈的责任感和使命感。',
    meaningEn: 'The Emperor Star symbolizes nobility, authority and leadership. Those with this star are natural leaders with excellent organizational skills.',
    careerZh: '适合从事管理、领导类工作，在政府机关、大企业中容易获得晋升机会。创业者可获贵人相助，事业发展顺遂。',
    careerEn: 'Suitable for management and leadership positions. Good prospects in government or large corporations.',
    relationshipZh: '感情方面较为理性，注重对方的品质和能力。婚姻运佳，易得贤内助或佳婿。但需注意不要过于强势。',
    relationshipEn: 'Rational in relationships, values partner\'s qualities. Good marriage prospects but avoid being too dominant.',
    wealthZh: '财运稳健，适合稳扎稳打的投资方式。正财运强，通过工作和事业积累财富。不宜投机冒险。',
    wealthEn: 'Stable wealth fortune. Strong in regular income through work and career. Avoid speculation.',
    healthZh: '整体健康状况良好，但需注意工作压力带来的身心疲劳。适当放松，保持作息规律。',
    healthEn: 'Generally good health, but watch for stress-related fatigue. Maintain regular schedule.',
  },
  {
    cardId: 'ziwei',
    cardName: '紫微',
    cardNameEn: 'Emperor',
    cardType: 'main',
    isReversed: true,
    meaningZh: '紫微逆位表示权威受到挑战，领导能力暂时受阻。可能过于固执己见，不善于接纳他人意见。需要放下身段，学会倾听和妥协。',
    meaningEn: 'Reversed Emperor indicates challenged authority and temporarily blocked leadership abilities. Need to be more flexible.',
    careerZh: '事业发展遇到瓶颈，可能面临权力斗争或职场竞争。建议韬光养晦，提升自身实力，等待时机。',
    careerEn: 'Career bottleneck, possible power struggles. Recommended to lay low and improve capabilities.',
    relationshipZh: '感情中容易产生控制欲，导致关系紧张。需要学会尊重对方的独立性，给彼此空间。',
    relationshipEn: 'May be too controlling in relationships. Learn to respect partner\'s independence.',
    wealthZh: '财运受阻，投资需谨慎。避免盲目追求高回报，保守理财为上策。',
    wealthEn: 'Blocked wealth fortune. Be conservative in investments and avoid high-risk ventures.',
    healthZh: '压力过大可能导致失眠、焦虑等问题。建议多运动，释放压力，调整心态。',
    healthEn: 'High stress may cause insomnia or anxiety. Exercise more to release pressure.',
  },
  // 辅星示例
  {
    cardId: 'zuofu',
    cardName: '左辅',
    cardNameEn: 'Left Assistant',
    cardType: 'auxiliary',
    isReversed: false,
    meaningZh: '左辅星象征贵人扶助，遇事有人相助。代表善缘、合作与支持。出现此星表示当前处境会得到他人的帮助和支持。',
    meaningEn: 'Left Assistant symbolizes benefactor support and cooperation. Indicates help from others.',
    careerZh: '工作中会遇到贵人相助，团队合作顺利。适合寻求合作伙伴，共同发展事业。',
    careerEn: 'Will receive help from mentors. Good for partnerships and collaborations.',
    relationshipZh: '人际关系和谐，朋友众多。感情方面容易得到长辈祝福，婚姻美满。',
    relationshipEn: 'Harmonious relationships and many friends. Blessed relationships.',
    wealthZh: '财运亨通，适合合伙投资。通过人脉和合作可获得财富增长。',
    wealthEn: 'Good wealth fortune through partnerships and networking.',
    healthZh: '健康状况良好，心情愉悦有助于身体健康。',
    healthEn: 'Good health aided by positive mood.',
  },
  // 十二长生示例
  {
    cardId: 'changsheng',
    cardName: '长生',
    cardNameEn: 'Birth',
    cardType: 'stage',
    isReversed: false,
    meaningZh: '长生代表新生、开始、生机勃勃。象征事物处于萌芽阶段，充满希望和潜力。适合开启新计划，把握新机遇。',
    meaningEn: 'Birth represents new beginnings, vitality and potential. Good time to start new ventures.',
    careerZh: '事业处于起步阶段，前景光明。虽然还在积累经验，但未来发展空间大。',
    careerEn: 'Career in early stages with bright prospects and growth potential.',
    relationshipZh: '感情萌芽，充满新鲜感。新的恋情可能开始，或现有关系进入新阶段。',
    relationshipEn: 'New romance budding or existing relationship entering new phase.',
    wealthZh: '财运开始好转，收入逐渐增加。适合长期投资，耐心等待收益。',
    wealthEn: 'Wealth fortune improving. Good for long-term investments.',
    healthZh: '精力充沛，身体状况良好。是调理身体、养成健康习惯的好时机。',
    healthEn: 'Energetic and healthy. Good time to establish healthy habits.',
  },
  {
    cardId: 'diwang',
    cardName: '帝旺',
    cardNameEn: 'Emperor Peak',
    cardType: 'stage',
    isReversed: false,
    meaningZh: '帝旺代表巅峰、繁荣、鼎盛时期。象征事物达到最高点，能量最强。此时应把握机会，全力以赴。',
    meaningEn: 'Emperor Peak represents the pinnacle of success and prosperity. Seize opportunities.',
    careerZh: '事业达到高峰，职位晋升，成就显著。是展现实力、获得认可的最佳时期。',
    careerEn: 'Career at its peak. Excellent time for promotion and recognition.',
    relationshipZh: '感情如鱼得水，关系稳固甜蜜。适合结婚、建立家庭。',
    relationshipEn: 'Relationship at its best. Good time for marriage and family.',
    wealthZh: '财运旺盛，收入大幅增加。投资回报丰厚，但需注意及时收益。',
    wealthEn: 'Peak wealth fortune with high returns. Consider taking profits.',
    healthZh: '身体状况极佳，精力旺盛。但需避免过度劳累，保持适度。',
    healthEn: 'Excellent health and energy. Avoid overexertion.',
  },
];

// 默认占卜提示词模板
export const DEFAULT_PROMPT = {
  name: '紫微斗数占卜提示词 v1.0',
  promptZh: `你是一位经验丰富的紫微斗数占卜师，精通中国传统命理学。

用户提出的问题：{{question}}

抽取的卡牌：
- 主星（代表现状）：{{mainStar}}
- 辅星（代表外部影响）：{{auxiliaryStar}}
- 十二长生（代表发展方向）：{{stage}}

相关卡牌知识库：
{{knowledge}}

请基于以上卡牌和知识库信息，为用户提供详细的占卜解读。解读应包括：

1. **综合分析**：整体解读三张卡牌的组合含义
2. **具体建议**：针对用户的问题给出实用的建议
3. **注意事项**：提醒用户需要注意的方面
4. **时机选择**：如果适用，建议最佳行动时机

请用专业、温和的语气，给用户信心和指引。`,

  promptEn: `You are an experienced Zi Wei Dou Shu diviner, proficient in traditional Chinese astrology.

User's question: {{question}}

Drawn cards:
- Main Star (current situation): {{mainStar}}
- Auxiliary Star (external influences): {{auxiliaryStar}}
- Twelve Stage (development direction): {{stage}}

Related card knowledge:
{{knowledge}}

Please provide a detailed divination interpretation based on the cards and knowledge above. The interpretation should include:

1. **Overall Analysis**: Comprehensive interpretation of the three-card combination
2. **Specific Advice**: Practical suggestions for the user's question
3. **Precautions**: Aspects the user should pay attention to
4. **Timing**: If applicable, suggest the best time for action

Please use a professional and gentle tone to give the user confidence and guidance.`,
  
  isActive: true,
};
