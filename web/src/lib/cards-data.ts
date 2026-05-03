// Zi Wei Dou Shu Cards Data
export interface Card {
  id: number;
  nameZh: string;
  nameEn: string;
  category: string;
  descriptionZh: string;
  descriptionEn: string;
  fortuneZh: string;
  fortuneEn: string;
}

export const cardsData: Card[] = [
  // 主星 (Major Stars)
  {
    id: 1,
    nameZh: '紫微',
    nameEn: 'Emperor Star',
    category: 'major',
    descriptionZh: '帝王之星，代表尊贵、权威与领导力',
    descriptionEn: 'The Emperor Star represents nobility, authority, and leadership',
    fortuneZh: '贵人相助，事业有成',
    fortuneEn: 'Noble people assist, career success awaits'
  },
  {
    id: 2,
    nameZh: '天机',
    nameEn: 'Heavenly Secret',
    category: 'major',
    descriptionZh: '智慧之星，代表聪明、机智与谋略',
    descriptionEn: 'The Wisdom Star represents intelligence, wit, and strategy',
    fortuneZh: '智慧引路，灵机应变',
    fortuneEn: 'Wisdom guides, flexibility brings success'
  },
  {
    id: 3,
    nameZh: '太阳',
    nameEn: 'Sun',
    category: 'major',
    descriptionZh: '光明之星，代表活力、热情与正直',
    descriptionEn: 'The Sun Star represents vitality, passion, and integrity',
    fortuneZh: '光明正大，前途光明',
    fortuneEn: 'Bright and righteous, promising future ahead'
  },
  {
    id: 4,
    nameZh: '武曲',
    nameEn: 'Military Star',
    category: 'major',
    descriptionZh: '财富之星，代表刚毅、果断与财运',
    descriptionEn: 'The Wealth Star represents determination, decisiveness, and fortune',
    fortuneZh: '刚毅果断，财运亨通',
    fortuneEn: 'Determined and decisive, wealth flows freely'
  },
  {
    id: 5,
    nameZh: '天同',
    nameEn: 'Heavenly Unity',
    category: 'major',
    descriptionZh: '福德之星，代表和谐、平安与享受',
    descriptionEn: 'The Blessing Star represents harmony, peace, and enjoyment',
    fortuneZh: '和谐平安，福寿双全',
    fortuneEn: 'Harmony and peace, blessings and longevity'
  },
  {
    id: 6,
    nameZh: '廉贞',
    nameEn: 'Pure Virtue',
    category: 'major',
    descriptionZh: '囚星，代表桃花、艺术与变化',
    descriptionEn: 'The Peach Blossom Star represents romance, art, and transformation',
    fortuneZh: '艺术天赋，魅力无限',
    fortuneEn: 'Artistic talent, unlimited charm'
  },
  {
    id: 7,
    nameZh: '天府',
    nameEn: 'Heavenly Mansion',
    category: 'major',
    descriptionZh: '财库之星，代表财富、稳重与守成',
    descriptionEn: 'The Treasury Star represents wealth, stability, and preservation',
    fortuneZh: '财源广进，稳重守成',
    fortuneEn: 'Wealth accumulates, stability maintained'
  },
  {
    id: 8,
    nameZh: '太阴',
    nameEn: 'Moon',
    category: 'major',
    descriptionZh: '田宅之星，代表柔和、内敛与财富',
    descriptionEn: 'The Moon Star represents gentleness, reserve, and prosperity',
    fortuneZh: '柔和内敛，财富积累',
    fortuneEn: 'Gentle and reserved, wealth accumulates'
  },
  {
    id: 9,
    nameZh: '贪狼',
    nameEn: 'Greedy Wolf',
    category: 'major',
    descriptionZh: '桃花之星，代表欲望、社交与机遇',
    descriptionEn: 'The Desire Star represents ambition, socializing, and opportunities',
    fortuneZh: '社交广泛，机遇多多',
    fortuneEn: 'Wide social circle, abundant opportunities'
  },
  {
    id: 10,
    nameZh: '巨门',
    nameEn: 'Giant Gate',
    category: 'major',
    descriptionZh: '口舌之星，代表口才、是非与辩论',
    descriptionEn: 'The Eloquence Star represents speech, disputes, and debate',
    fortuneZh: '口才出众，谨言慎行',
    fortuneEn: 'Excellent eloquence, speak with caution'
  },
  {
    id: 11,
    nameZh: '天相',
    nameEn: 'Heavenly Minister',
    category: 'major',
    descriptionZh: '印星，代表辅佐、服务与协调',
    descriptionEn: 'The Minister Star represents assistance, service, and coordination',
    fortuneZh: '辅佐他人，和谐协调',
    fortuneEn: 'Assist others, harmony and coordination'
  },
  {
    id: 12,
    nameZh: '天梁',
    nameEn: 'Heavenly Support',
    category: 'major',
    descriptionZh: '荫星，代表庇护、长辈与智慧',
    descriptionEn: 'The Protection Star represents shelter, elders, and wisdom',
    fortuneZh: '长辈庇护，智慧相随',
    fortuneEn: 'Elder protection, wisdom accompanies'
  },
  {
    id: 13,
    nameZh: '七杀',
    nameEn: 'Seven Killings',
    category: 'major',
    descriptionZh: '将星，代表勇敢、冲动与变动',
    descriptionEn: 'The General Star represents courage, impulse, and change',
    fortuneZh: '勇往直前，勇敢突破',
    fortuneEn: 'March forward bravely, breakthrough courageously'
  },
  {
    id: 14,
    nameZh: '破军',
    nameEn: 'Army Breaker',
    category: 'major',
    descriptionZh: '耗星，代表破坏、创新与消耗',
    descriptionEn: 'The Destroyer Star represents destruction, innovation, and consumption',
    fortuneZh: '破旧立新，创新突破',
    fortuneEn: 'Break old, establish new, innovative breakthrough'
  },
  
  // 辅星 (Auxiliary Stars)
  {
    id: 15,
    nameZh: '文昌',
    nameEn: 'Literary Star',
    category: 'auxiliary',
    descriptionZh: '文曲之星，代表学问、考试与文采',
    descriptionEn: 'The Scholar Star represents learning, examinations, and literary talent',
    fortuneZh: '学业有成，文采飞扬',
    fortuneEn: 'Academic success, literary excellence'
  },
  {
    id: 16,
    nameZh: '文曲',
    nameEn: 'Literary Music',
    category: 'auxiliary',
    descriptionZh: '文艺之星，代表艺术、才华与灵感',
    descriptionEn: 'The Art Star represents artistry, talent, and inspiration',
    fortuneZh: '艺术天赋，才华横溢',
    fortuneEn: 'Artistic talent, exceptional abilities'
  },
  {
    id: 17,
    nameZh: '左辅',
    nameEn: 'Left Assistant',
    category: 'auxiliary',
    descriptionZh: '贵人之星，代表帮助、支持与协助',
    descriptionEn: 'The Helper Star represents aid, support, and assistance',
    fortuneZh: '贵人相助，左右逢源',
    fortuneEn: 'Noble assistance, support from all sides'
  },
  {
    id: 18,
    nameZh: '右弼',
    nameEn: 'Right Assistant',
    category: 'auxiliary',
    descriptionZh: '贵人之星，代表辅助、配合与支援',
    descriptionEn: 'The Support Star represents assistance, cooperation, and backing',
    fortuneZh: '得道多助，众望所归',
    fortuneEn: 'Righteous path brings support, popular expectations'
  },
  {
    id: 19,
    nameZh: '天魁',
    nameEn: 'Heavenly Leader',
    category: 'auxiliary',
    descriptionZh: '日贵人，代表白天的贵人与机遇',
    descriptionEn: 'Day Noble represents daytime benefactors and opportunities',
    fortuneZh: '日间贵人，明途指引',
    fortuneEn: 'Daytime benefactor, clear path guidance'
  },
  {
    id: 20,
    nameZh: '天钺',
    nameEn: 'Heavenly Halberd',
    category: 'auxiliary',
    descriptionZh: '夜贵人，代表夜晚的贵人与帮助',
    descriptionEn: 'Night Noble represents nighttime benefactors and help',
    fortuneZh: '夜间贵人，暗中相助',
    fortuneEn: 'Nighttime benefactor, hidden assistance'
  },
  {
    id: 21,
    nameZh: '禄存',
    nameEn: 'Salary Preservation',
    category: 'auxiliary',
    descriptionZh: '财禄之星，代表财富、收入与储蓄',
    descriptionEn: 'The Salary Star represents wealth, income, and savings',
    fortuneZh: '财禄丰厚，收入稳定',
    fortuneEn: 'Abundant salary, stable income'
  },
  {
    id: 22,
    nameZh: '天马',
    nameEn: 'Heavenly Horse',
    category: 'auxiliary',
    descriptionZh: '驿马之星，代表奔波、变动与远行',
    descriptionEn: 'The Travel Star represents movement, change, and journeys',
    fortuneZh: '奔波劳碌，远行有成',
    fortuneEn: 'Busy travels, distant journeys succeed'
  },
  
  // 煞星 (Malefic Stars) - 40 more cards
  {
    id: 23,
    nameZh: '擎羊',
    nameEn: 'Goat Blade',
    category: 'malefic',
    descriptionZh: '刑星，代表刑罚、阻碍与挫折',
    descriptionEn: 'The Punishment Star represents penalties, obstacles, and setbacks',
    fortuneZh: '遇挫折时需坚韧，终能克服',
    fortuneEn: 'Face setbacks with resilience, overcome eventually'
  },
  {
    id: 24,
    nameZh: '陀罗',
    nameEn: 'Spinning Top',
    category: 'malefic',
    descriptionZh: '忌星，代表拖延、纠缠与迟滞',
    descriptionEn: 'The Delay Star represents procrastination, entanglement, and stagnation',
    fortuneZh: '切勿拖延，果断行动',
    fortuneEn: "Don't delay, act decisively"
  },
  {
    id: 25,
    nameZh: '火星',
    nameEn: 'Fire Star',
    category: 'malefic',
    descriptionZh: '急躁之星，代表冲动、急躁与争执',
    descriptionEn: 'The Impulsive Star represents haste, impatience, and disputes',
    fortuneZh: '冷静思考，避免冲动',
    fortuneEn: 'Think calmly, avoid impulsiveness'
  },
  {
    id: 26,
    nameZh: '铃星',
    nameEn: 'Bell Star',
    category: 'malefic',
    descriptionZh: '暗燃之星，代表暗中的困扰与压力',
    descriptionEn: 'The Smolder Star represents hidden troubles and pressure',
    fortuneZh: '暗藏压力，需要释放',
    fortuneEn: 'Hidden pressure, needs release'
  },
  {
    id: 27,
    nameZh: '地空',
    nameEn: 'Earth Void',
    category: 'malefic',
    descriptionZh: '空亡之星，代表虚幻、不稳与失落',
    descriptionEn: 'The Void Star represents illusion, instability, and loss',
    fortuneZh: '脚踏实地，务实为先',
    fortuneEn: 'Stay grounded, practicality first'
  },
  {
    id: 28,
    nameZh: '地劫',
    nameEn: 'Earth Robbery',
    category: 'malefic',
    descriptionZh: '劫杀之星，代表破财、损失与变故',
    descriptionEn: 'The Robbery Star represents financial loss, damage, and accidents',
    fortuneZh: '谨慎理财，防范损失',
    fortuneEn: 'Manage finances carefully, prevent loss'
  },
  
  // Additional supporting stars (29-108)
  // For brevity, we'll add representative samples
  {
    id: 29,
    nameZh: '天空',
    nameEn: 'Heavenly Void',
    category: 'supporting',
    descriptionZh: '代表创意、想象与超越',
    descriptionEn: 'Represents creativity, imagination, and transcendence',
    fortuneZh: '天马行空，创意无限',
    fortuneEn: 'Boundless imagination, unlimited creativity'
  },
  {
    id: 30,
    nameZh: '天刑',
    nameEn: 'Heavenly Punishment',
    category: 'supporting',
    descriptionZh: '代表法律、规则与约束',
    descriptionEn: 'Represents law, rules, and constraints',
    fortuneZh: '遵守规则，公正处事',
    fortuneEn: 'Follow rules, act with justice'
  },
  {
    id: 31,
    nameZh: '天姚',
    nameEn: 'Heavenly Beauty',
    category: 'supporting',
    descriptionZh: '代表美貌、魅力与吸引力',
    descriptionEn: 'Represents beauty, charm, and attraction',
    fortuneZh: '魅力四射，吸引众人',
    fortuneEn: 'Charismatic, attracts many'
  },
  {
    id: 32,
    nameZh: '天哭',
    nameEn: 'Heavenly Cry',
    category: 'supporting',
    descriptionZh: '代表悲伤、哭泣与情感',
    descriptionEn: 'Represents sorrow, tears, and emotions',
    fortuneZh: '释放情感，疗愈心灵',
    fortuneEn: 'Release emotions, heal the soul'
  },
  {
    id: 33,
    nameZh: '天虚',
    nameEn: 'Heavenly Emptiness',
    category: 'supporting',
    descriptionZh: '代表虚无、空灵与超脱',
    descriptionEn: 'Represents nothingness, ethereal, and detachment',
    fortuneZh: '超脱世俗，精神升华',
    fortuneEn: 'Transcend mundane, spiritual elevation'
  },
  {
    id: 34,
    nameZh: '龙池',
    nameEn: 'Dragon Pool',
    category: 'supporting',
    descriptionZh: '代表艺术、美学与品味',
    descriptionEn: 'Represents art, aesthetics, and taste',
    fortuneZh: '艺术品味，美学修养',
    fortuneEn: 'Artistic taste, aesthetic cultivation'
  },
  {
    id: 35,
    nameZh: '凤阁',
    nameEn: 'Phoenix Pavilion',
    category: 'supporting',
    descriptionZh: '代表高雅、文化与修养',
    descriptionEn: 'Represents elegance, culture, and refinement',
    fortuneZh: '高雅文化，涵养深厚',
    fortuneEn: 'Elegant culture, deep refinement'
  },
  {
    id: 36,
    nameZh: '红鸾',
    nameEn: 'Red Phoenix',
    category: 'supporting',
    descriptionZh: '代表婚姻、喜庆与桃花',
    descriptionEn: 'Represents marriage, celebration, and romance',
    fortuneZh: '喜事临门，良缘将至',
    fortuneEn: 'Joy approaches, good match coming'
  },
  {
    id: 37,
    nameZh: '天喜',
    nameEn: 'Heavenly Joy',
    category: 'supporting',
    descriptionZh: '代表喜悦、庆典与好事',
    descriptionEn: 'Represents joy, celebration, and good fortune',
    fortuneZh: '喜事连连，笑口常开',
    fortuneEn: 'Continuous joy, constant smiles'
  },
  {
    id: 38,
    nameZh: '孤辰',
    nameEn: 'Lonely Star',
    category: 'supporting',
    descriptionZh: '代表孤独、独立与自省',
    descriptionEn: 'Represents loneliness, independence, and self-reflection',
    fortuneZh: '独立自主，自我成长',
    fortuneEn: 'Independent, self-growth'
  },
  {
    id: 39,
    nameZh: '寡宿',
    nameEn: 'Widowhood',
    category: 'supporting',
    descriptionZh: '代表孤寂、内敛与沉思',
    descriptionEn: 'Represents solitude, reserve, and contemplation',
    fortuneZh: '沉思内省，智慧累积',
    fortuneEn: 'Contemplation, wisdom accumulates'
  },
  {
    id: 40,
    nameZh: '蜚廉',
    nameEn: 'Flying Integrity',
    category: 'supporting',
    descriptionZh: '代表流言、传播与沟通',
    descriptionEn: 'Represents rumors, communication, and dissemination',
    fortuneZh: '谨言慎行，真诚沟通',
    fortuneEn: 'Speak cautiously, communicate sincerely'
  },
  // Generate remaining cards (41-108) as placeholders with variations
  ...Array.from({ length: 68 }, (_, i) => ({
    id: 41 + i,
    nameZh: `星宿${41 + i}`,
    nameEn: `Star ${41 + i}`,
    category: 'supporting',
    descriptionZh: `神秘力量之星，带来不同的能量与指引`,
    descriptionEn: `Mystical power star, bringing different energies and guidance`,
    fortuneZh: `顺应天时，把握机遇`,
    fortuneEn: `Follow the timing, seize opportunities`
  }))
];

export function getCard(id: number): Card | undefined {
  return cardsData.find(card => card.id === id);
}

export function getCards(ids: number[]): Card[] {
  return ids.map(id => getCard(id)).filter(Boolean) as Card[];
}
