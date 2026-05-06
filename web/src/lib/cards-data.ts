export interface Card {
  id: string
  nameEn: string
  nameZh: string
  category: 'major' | 'auxiliary' | 'malefic' | 'supporting'
  descriptionEn: string
  descriptionZh: string
  fortuneEn: string
  fortuneZh: string
  element: 'fire' | 'earth' | 'metal' | 'water' | 'wood'
  gradient: string
}

export const cards: Card[] = [
  // 14 Main Stars (主星)
  {
    id: 'zixuan',
    nameEn: 'Zi Xuan (Purple Mystery)',
    nameZh: '紫微星',
    category: 'major',
    descriptionEn: 'The Emperor Star, representing authority, nobility, and leadership. It governs destiny and brings opportunities for advancement.',
    descriptionZh: '帝王之星，代表权威、尊贵与领导力。主宰命运，带来晋升发展的机遇。',
    fortuneEn: 'Great fortune in career and status. Leadership opportunities arise.',
    fortuneZh: '事业地位大吉，有领导晋升之运。',
    element: 'earth',
    gradient: 'from-purple-600 via-purple-700 to-indigo-800',
  },
  {
    id: 'tianji',
    nameEn: 'Tian Ji (Heavenly Mechanism)',
    nameZh: '天机星',
    category: 'major',
    descriptionEn: 'The Cleverness Star, symbolizing intelligence, strategy, and wisdom. Associated with planning and innovative thinking.',
    descriptionZh: '智慧之星，象征聪明、谋略与智慧。善于策划，富有创新思维。',
    fortuneEn: 'Creative insights and strategic planning bring success.',
    fortuneZh: '创意灵感与策略规划带来成功。',
    element: 'wood',
    gradient: 'from-blue-500 via-cyan-600 to-blue-700',
  },
  {
    id: 'taiyang',
    nameEn: 'Tai Yang (Great Sun)',
    nameZh: '太阳星',
    category: 'major',
    descriptionEn: 'The Sun Star, representing brightness, warmth, and public affairs. Brings fame, recognition, and masculine energy.',
    descriptionZh: '太阳之星，代表光明、温暖与公众事务。带来名声、认可与阳刚之气。',
    fortuneEn: 'Public recognition and influence grow. Opportunities in communications.',
    fortuneZh: '公众声望提升，沟通表达方面有机缘。',
    element: 'fire',
    gradient: 'from-yellow-400 via-amber-500 to-orange-500',
  },
  {
    id: 'wuqu',
    nameEn: 'Wu Qu (Wu Tang)',
    nameZh: '武曲星',
    category: 'major',
    descriptionEn: 'The Military Star, representing determination, courage, and financial matters. Associated with wealth through persistence.',
    descriptionZh: '刚毅之星，代表坚毅、勇敢与财利。凭借坚持获得财富。',
    fortuneEn: 'Financial growth through perseverance. Unexpected income possible.',
    fortuneZh: '通过坚持获得财务增长，可能有意外收入。',
    element: 'metal',
    gradient: 'from-slate-500 via-gray-600 to-slate-700',
  },
  {
    id: 'tiantong',
    nameEn: 'Tian Tong (Heavenly Unity)',
    nameZh: '天同星',
    category: 'major',
    descriptionEn: 'The Heavenly Harmony Star, symbolizing happiness, contentment, and diplomacy. Brings joy and smooth relationships.',
    descriptionZh: '福禄之星，象征快乐、满足与圆滑。带来愉悦与和谐的人际关系。',
    fortuneEn: 'Harmonious relationships and enjoyable activities prevail.',
    fortuneZh: '人际关系和谐，愉快活动增多。',
    element: 'water',
    gradient: 'from-teal-400 via-emerald-500 to-teal-600',
  },
  {
    id: 'lianzhen',
    nameEn: 'Lian Zhen (Pure Frame)',
    nameZh: '廉贞星',
    category: 'major',
    descriptionEn: 'The Punishment Star, representing passion, controversy, and transformation. Associated with intense emotions and changes.',
    descriptionZh: '囚星，代表热情、争议与转变。与强烈情感和变化相关。',
    fortuneEn: 'Passionate pursuits but beware of conflicts. Transformation ahead.',
    fortuneZh: '追求热情但需防纠纷，前方有转变。',
    element: 'fire',
    gradient: 'from-red-500 via-rose-600 to-red-600',
  },
  {
    id: 'tianfu',
    nameEn: 'Tian Fu (Heavenly Wealth)',
    nameZh: '天府星',
    category: 'major',
    descriptionEn: 'The Heaven Store Star, representing abundance, security, and management. Brings stability and prosperity.',
    descriptionZh: '府相之星，代表富足、安全与管理。带来稳定与繁荣。',
    fortuneEn: 'Financial security and stable growth. Good for negotiations.',
    fortuneZh: '财务稳定增长，适合谈判交易。',
    element: 'earth',
    gradient: 'from-orange-500 via-amber-600 to-orange-600',
  },
  {
    id: 'taiyin',
    nameEn: 'Tai Yin (Great Yin)',
    nameZh: '太阴星',
    category: 'major',
    descriptionEn: 'The Moon Star, representing femininity, intuition, and domestic affairs. Associated with creativity and emotional depth.',
    descriptionZh: '月亮之星，代表阴性、直觉与家宅事务。与创造力和情感深度相关。',
    fortuneEn: 'Intuitive insights and domestic harmony enhance wellbeing.',
    fortuneZh: '直觉敏锐，家宅和睦，有助身心健康。',
    element: 'water',
    gradient: 'from-sky-300 via-slate-400 to-gray-500',
  },
  {
    id: 'tanlang',
    nameEn: 'Tan Lang (Greedy Wolf)',
    nameZh: '贪狼星',
    category: 'major',
    descriptionEn: 'The Greedy Wolf Star, symbolizing desire, ambition, and social interaction. Associated with passion and pursuit of goals.',
    descriptionZh: '欲望之星，象征欲望、野心与社交。追求目标时充满热情。',
    fortuneEn: 'Ambition drives success but guard against excess desires.',
    fortuneZh: '野心推动成功，但需防范过度欲望。',
    element: 'water',
    gradient: 'from-pink-500 via-rose-600 to-pink-600',
  },
  {
    id: 'jumen',
    nameEn: 'Ju Men (Giant Gate)',
    nameZh: '巨门星',
    category: 'major',
    descriptionEn: 'The Giant Gate Star, representing communication, secrets, and hidden knowledge. Associated with speech and persuasion.',
    descriptionZh: '暗星，代表沟通、秘密与隐藏知识。与言语表达和说服能力相关。',
    fortuneEn: 'Communication skills shine. Hidden opportunities may emerge.',
    fortuneZh: '沟通能力出色，隐藏的机缘可能出现。',
    element: 'earth',
    gradient: 'from-stone-500 via-zinc-600 to-stone-600',
  },
  {
    id: 'tianxiang',
    nameEn: 'Tian Xiang (Heavenly Minister)',
    nameZh: '天相星',
    category: 'major',
    descriptionEn: 'The Minister Star, representing service, support, and diplomacy. Associated with helping others and maintaining balance.',
    descriptionZh: '印星，代表服务、辅佐与调和。善于助人，维持平衡。',
    fortuneEn: 'Support from others brings success. Diplomacy rewarded.',
    fortuneZh: '得他助力成功，圆融得体有收获。',
    element: 'water',
    gradient: 'from-indigo-400 via-violet-500 to-indigo-600',
  },
  {
    id: 'tianliang',
    nameEn: 'Tian Liang (Heavenly Pillar)',
    nameZh: '天梁星',
    category: 'major',
    descriptionEn: 'The Roof Beam Star, representing protection, supervision, and longevity. Associated with guidance and elder wisdom.',
    descriptionZh: '荫星，代表庇护、监察与长寿。与指导教化和长辈智慧相关。',
    fortuneEn: 'Protection and guidance available. Long-term planning favored.',
    fortuneZh: '有庇护指导，长远规划有利。',
    element: 'earth',
    gradient: 'from-yellow-600 via-amber-700 to-yellow-700',
  },
  {
    id: 'qisha',
    nameEn: 'Qi Sha (Seven Killings)',
    nameZh: '七杀星',
    category: 'malefic',
    descriptionEn: 'The Seven Killings Star, representing challenges, destruction, and radical changes. Associated with intense pressure and breakthroughs.',
    descriptionZh: '将星，代表挑战、破坏与激烈变动。与强大压力和突破相关。',
    fortuneEn: 'Major transformation ahead. Courage needed to overcome challenges.',
    fortuneZh: '前方有重大转变，需要勇气克服挑战。',
    element: 'metal',
    gradient: 'from-red-700 via-red-800 to-rose-900',
  },
  {
    id: 'pojun',
    nameEn: 'Po Jun (Broken Army)',
    nameZh: '破军星',
    category: 'malefic',
    descriptionEn: 'The Broken Army Star, representing destruction, revolution, and renewal. Associated with endings and new beginnings.',
    descriptionZh: '耗星，代表破坏、革新与更新。与结束和新的开始相关。',
    fortuneEn: 'Old patterns break down. New ventures may succeed.',
    fortuneZh: '旧有格局打破新冒险可能成功。',
    element: 'water',
    gradient: 'from-gray-700 via-slate-800 to-gray-900',
  },
  // 6 Auxiliary Stars (辅星)
  {
    id: 'wenchang',
    nameEn: 'Wen Chang (Civil Glory)',
    nameZh: '文昌星',
    category: 'auxiliary',
    descriptionEn: 'The Literary Glory Star, representing literature, education, and official recognition. Associated with academic achievement.',
    descriptionZh: '文桂星，代表文学、教育与功名。与学业成就相关。',
    fortuneEn: 'Academic pursuits favored. Recognition for intellectual work.',
    fortuneZh: '学业有利，脑力工作获认可。',
    element: 'wood',
    gradient: 'from-green-400 via-emerald-500 to-green-600',
  },
  {
    id: 'wenqu',
    nameEn: 'Wen Qu (Literary Comet)',
    nameZh: '文曲星',
    category: 'auxiliary',
    descriptionEn: 'The Literary Moon Star, representing artistic talent, eloquence, and creativity. Associated with artistic achievements.',
    descriptionZh: '文魁星，代表艺术才华、口才与创造力。与艺术成就相关。',
    fortuneEn: 'Artistic expression brings joy and recognition.',
    fortuneZh: '艺术表现带来快乐与认可。',
    element: 'water',
    gradient: 'from-cyan-400 via-teal-500 to-cyan-600',
  },
  {
    id: 'zuofu',
    nameEn: 'Zuo Fu (Left Assistant)',
    nameZh: '左辅星',
    category: 'supporting',
    descriptionEn: 'The Left Assistant Star, representing support, assistance, and collaboration. Associated with helpful companions.',
    descriptionZh: '助星，代表协助、辅佐与合作。有贵人相助。',
    fortuneEn: 'Helpful allies appear. Collaborative efforts succeed.',
    fortuneZh: '有助力出现，合作之事易成。',
    element: 'earth',
    gradient: 'from-lime-400 via-green-500 to-lime-500',
  },
  {
    id: 'youbi',
    nameEn: 'You Bi (Right Guard)',
    nameZh: '右弼星',
    category: 'supporting',
    descriptionEn: 'The Right Guard Star, representing guidance, protection, and cultural refinement. Associated with moral support.',
    descriptionZh: '护星，代表引导、护卫与文雅。有精神支持。',
    fortuneEn: 'Moral support strengthens resolve. Cultural pursuits enrich life.',
    fortuneZh: '精神支持增强决心，文化追求丰富生活。',
    element: 'water',
    gradient: 'from-blue-400 via-sky-500 to-blue-500',
  },
  {
    id: 'tiankui',
    nameEn: 'Tian Kui (Heavenly Crest)',
    nameZh: '天魁星',
    category: 'supporting',
    descriptionEn: 'The Heaven Gate Star, representing noble help, opportunities, and social advancement. Associated with fortunate encounters.',
    descriptionZh: '魁星，代表贵人相助、机遇与社会晋升。与幸运相遇相关。',
    fortuneEn: 'Noble assistance available. Doors open for advancement.',
    fortuneZh: '有贵人相助，晋升之门开启。',
    element: 'fire',
    gradient: 'from-amber-400 via-orange-500 to-amber-500',
  },
  {
    id: 'tianyue',
    nameEn: 'Tian Yue (Heavenly Bond)',
    nameZh: '天钺星',
    category: 'supporting',
    descriptionEn: 'The Heaven Halberd Star, representing spiritual protection, contracts, and binding agreements. Associated with reliable partnerships.',
    descriptionZh: '钺星，代表精神保护、契约与约定。与可靠的伙伴关系相关。',
    fortuneEn: 'Reliable partnerships form. Agreements honored.',
    fortuneZh: '建立可靠伙伴关系，约定受尊重。',
    element: 'metal',
    gradient: 'from-sky-500 via-blue-600 to-sky-600',
  },
]

export const getCardById = (id: string): Card | undefined => {
  return cards.find(card => card.id === id)
}

export const getRandomCards = (count: number = 3): Card[] => {
  const shuffled = [...cards].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

export const getCardsByCategory = (category: Card['category']): Card[] => {
  return cards.filter(card => card.category === category)
}

export const getMajorStars = (): Card[] => {
  return cards.filter(card => card.category === 'major' || card.category === 'malefic')
}

export const getElementColor = (element: Card['element']): string => {
  const colors = {
    fire: 'text-red-500',
    earth: 'text-amber-600',
    metal: 'text-gray-400',
    water: 'text-blue-400',
    wood: 'text-green-500',
  }
  return colors[element]
}

export const getElementEmoji = (element: Card['element']): string => {
  const emojis = {
    fire: '🔥',
    earth: '🏔️',
    metal: '⚔️',
    water: '💧',
    wood: '🌳',
  }
  return emojis[element]
}
