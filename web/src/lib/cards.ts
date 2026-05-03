import { DivinationCard } from '../types';

export const DIVINATION_CARDS: DivinationCard[] = [
  {
    id: 'ziwei',
    name: { zh: '紫微星', en: 'Emperor Star' },
    description: { 
      zh: '帝王之星，象征权威与领导力',
      en: 'The emperor star, symbolizing authority and leadership'
    },
    image: '🌟',
    type: 'major'
  },
  {
    id: 'tianji',
    name: { zh: '天机星', en: 'Strategy Star' },
    description: { 
      zh: '智谋之星，代表智慧与计划',
      en: 'The strategy star, representing wisdom and planning'
    },
    image: '🧠',
    type: 'major'
  },
  {
    id: 'taiyang',
    name: { zh: '太阳星', en: 'Sun Star' },
    description: { 
      zh: '光明之星，象征积极与活力',
      en: 'The sun star, symbolizing positivity and vitality'
    },
    image: '☀️',
    type: 'major'
  },
  {
    id: 'wuqu',
    name: { zh: '武曲星', en: 'Warrior Star' },
    description: { 
      zh: '财富之星，代表决断与财运',
      en: 'The wealth star, representing determination and fortune'
    },
    image: '💰',
    type: 'major'
  },
  {
    id: 'tiantong',
    name: { zh: '天同星', en: 'Harmony Star' },
    description: { 
      zh: '福德之星，象征平和与享受',
      en: 'The blessing star, symbolizing peace and enjoyment'
    },
    image: '☮️',
    type: 'major'
  },
  {
    id: 'lianzhen',
    name: { zh: '廉贞星', en: 'Integrity Star' },
    description: { 
      zh: '变化之星，代表改革与转变',
      en: 'The change star, representing reform and transformation'
    },
    image: '🔄',
    type: 'major'
  },
  {
    id: 'tianfu',
    name: { zh: '天府星', en: 'Treasury Star' },
    description: { 
      zh: '财库之星，象征稳定与积累',
      en: 'The treasury star, symbolizing stability and accumulation'
    },
    image: '🏛️',
    type: 'major'
  },
  {
    id: 'taiyin',
    name: { zh: '太阴星', en: 'Moon Star' },
    description: { 
      zh: '月亮之星，代表柔和与智慧',
      en: 'The moon star, representing gentleness and wisdom'
    },
    image: '🌙',
    type: 'major'
  },
  {
    id: 'tanlang',
    name: { zh: '贪狼星', en: 'Greedy Wolf Star' },
    description: { 
      zh: '欲望之星，象征追求与变化',
      en: 'The desire star, symbolizing pursuit and change'
    },
    image: '🐺',
    type: 'major'
  },
  {
    id: 'jumen',
    name: { zh: '巨门星', en: 'Great Door Star' },
    description: { 
      zh: '是非之星，代表沟通与口才',
      en: 'The communication star, representing eloquence'
    },
    image: '🚪',
    type: 'major'
  },
  {
    id: 'tianxiang',
    name: { zh: '天相星', en: 'Minister Star' },
    description: { 
      zh: '辅佐之星，象征协助与支持',
      en: 'The assistant star, symbolizing support and help'
    },
    image: '🤝',
    type: 'major'
  },
  {
    id: 'tianliang',
    name: { zh: '天梁星', en: 'Elder Star' },
    description: { 
      zh: '长者之星，代表经验与庇护',
      en: 'The elder star, representing experience and protection'
    },
    image: '🧙',
    type: 'major'
  },
  {
    id: 'qisha',
    name: { zh: '七杀星', en: 'Seven Killings Star' },
    description: { 
      zh: '冲锋之星，象征勇气与行动',
      en: 'The warrior star, symbolizing courage and action'
    },
    image: '⚔️',
    type: 'major'
  },
  {
    id: 'pojun',
    name: { zh: '破军星', en: 'Army Breaker Star' },
    description: { 
      zh: '突破之星，代表创新与改变',
      en: 'The breakthrough star, representing innovation and change'
    },
    image: '💥',
    type: 'major'
  }
];

export function getRandomCards(count: number): DivinationCard[] {
  const shuffled = [...DIVINATION_CARDS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function getCardById(id: string): DivinationCard | undefined {
  return DIVINATION_CARDS.find(card => card.id === id);
}
