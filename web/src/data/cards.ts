import { DivinationCard } from '../types';

// 72张紫微斗数卡牌数据
export const DIVINATION_CARDS: DivinationCard[] = [
  // 紫微星系 (Purple Star System)
  {
    id: 0,
    name_en: "Purple Star",
    name_zh: "紫微星",
    description_en: "Emperor star, authority and leadership",
    description_zh: "帝王星，权威与领导",
    element: "earth",
    palace: "destiny"
  },
  {
    id: 1,
    name_en: "Heavenly Palace",
    name_zh: "天府星",
    description_en: "Treasury star, wealth and stability",
    description_zh: "财库星，财富与稳定",
    element: "earth",
    palace: "wealth"
  },
  {
    id: 2,
    name_en: "Military Commander",
    name_zh: "武曲星",
    description_en: "Finance star, determination and willpower",
    description_zh: "财帛星，决心与意志",
    element: "metal",
    palace: "career"
  },
  {
    id: 3,
    name_en: "Celestial Minister",
    name_zh: "天相星",
    description_en: "Clothing and food, support and assistance",
    description_zh: "衣食星，支持与协助",
    element: "water",
    palace: "career"
  },
  
  // 天机星系 (Heavenly Mechanism System)
  {
    id: 4,
    name_en: "Heavenly Mechanism",
    name_zh: "天机星",
    description_en: "Wisdom star, intelligence and strategy",
    description_zh: "智慧星，聪明与策略",
    element: "wood",
    palace: "siblings"
  },
  {
    id: 5,
    name_en: "Moon",
    name_zh: "太阴星",
    description_en: "Feminine energy, intuition and emotions",
    description_zh: "阴性能量，直觉与情感",
    element: "water",
    palace: "wealth"
  },
  {
    id: 6,
    name_en: "Greedy Wolf",
    name_zh: "贪狼星",
    description_en: "Desire star, ambition and passion",
    description_zh: "欲望星，野心与激情",
    element: "wood",
    palace: "peach"
  },
  {
    id: 7,
    name_en: "Giant Gate",
    name_zh: "巨门星",
    description_en: "Speech star, communication and disputes",
    description_zh: "口舌星，沟通与纷争",
    element: "water",
    palace: "siblings"
  },
  
  // 太阳星系 (Sun System)
  {
    id: 8,
    name_en: "Sun",
    name_zh: "太阳星",
    description_en: "Yang energy, vitality and authority",
    description_zh: "阳性能量，活力与权威",
    element: "fire",
    palace: "father"
  },
  {
    id: 9,
    name_en: "Heavenly Beam",
    name_zh: "天梁星",
    description_en: "Protection star, wisdom and longevity",
    description_zh: "荫护星，智慧与长寿",
    element: "earth",
    palace: "parents"
  },
  {
    id: 10,
    name_en: "Seven Killings",
    name_zh: "七杀星",
    description_en: "General star, courage and conflict",
    description_zh: "将星，勇气与冲突",
    element: "metal",
    palace: "migration"
  },
  
  // 天同星系 (Heavenly Unity System)
  {
    id: 11,
    name_en: "Heavenly Unity",
    name_zh: "天同星",
    description_en: "Fortune star, happiness and harmony",
    description_zh: "福星，快乐与和谐",
    element: "water",
    palace: "fortune"
  },
  {
    id: 12,
    name_en: "Heavenly Secret",
    name_zh: "天机星",
    description_en: "Planning star, analysis and planning",
    description_zh: "谋略星，分析与计划",
    element: "wood",
    palace: "career"
  },
  
  // 廉贞星系 (Pure Virtue System)
  {
    id: 13,
    name_en: "Pure Virtue",
    name_zh: "廉贞星",
    description_en: "Transformation star, change and passion",
    description_zh: "次桃花星，变化与激情",
    element: "fire",
    palace: "peach"
  },
  {
    id: 14,
    name_en: "Army Breaker",
    name_zh: "破军星",
    description_en: "Pioneer star, destruction and creation",
    description_zh: "先锋星，破坏与创造",
    element: "water",
    palace: "children"
  },
  
  // 文昌文曲 (Literary Stars)
  {
    id: 15,
    name_en: "Literary Prosperity",
    name_zh: "文昌星",
    description_en: "Academic excellence and literary talent",
    description_zh: "学业优秀与文学才华",
    element: "metal",
    palace: "career"
  },
  {
    id: 16,
    name_en: "Literary Music",
    name_zh: "文曲星",
    description_en: "Artistic talent and eloquence",
    description_zh: "艺术才华与口才",
    element: "water",
    palace: "career"
  },
  
  // 左辅右弼 (Assistant Stars)
  {
    id: 17,
    name_en: "Left Assistant",
    name_zh: "左辅星",
    description_en: "Helper star, support and assistance",
    description_zh: "助力星，支持与协助",
    element: "earth",
    palace: "assistant"
  },
  {
    id: 18,
    name_en: "Right Assistant",
    name_zh: "右弼星",
    description_en: "Helper star, guidance and support",
    description_zh: "辅助星，指导与支持",
    element: "earth",
    palace: "assistant"
  },
  
  // 天魁天钺 (Noble Stars)
  {
    id: 19,
    name_en: "Heavenly Leader",
    name_zh: "天魁星",
    description_en: "Noble star, opportunities and mentors",
    description_zh: "贵人星，机会与导师",
    element: "fire",
    palace: "assistant"
  },
  {
    id: 20,
    name_en: "Heavenly Halberd",
    name_zh: "天钺星",
    description_en: "Noble star, protection and blessings",
    description_zh: "贵人星，庇护与祝福",
    element: "fire",
    palace: "assistant"
  },
  
  // 禄存 (Wealth Star)
  {
    id: 21,
    name_en: "Wealth Storage",
    name_zh: "禄存星",
    description_en: "Wealth accumulation and fortune",
    description_zh: "财富积累与福运",
    element: "earth",
    palace: "wealth"
  },
  
  // 天马 (Heavenly Horse)
  {
    id: 22,
    name_en: "Heavenly Horse",
    name_zh: "天马星",
    description_en: "Movement star, travel and changes",
    description_zh: "驿马星，旅行与变动",
    element: "fire",
    palace: "migration"
  },
  
  // 化禄化权化科化忌 (Transformation Stars)
  {
    id: 23,
    name_en: "Transform Wealth",
    name_zh: "化禄星",
    description_en: "Fortune transformation, prosperity",
    description_zh: "福运转化，繁荣昌盛",
    element: "wood",
    palace: "wealth"
  },
  {
    id: 24,
    name_en: "Transform Authority",
    name_zh: "化权星",
    description_en: "Power transformation, leadership",
    description_zh: "权力转化，领导能力",
    element: "wood",
    palace: "career"
  },
  {
    id: 25,
    name_en: "Transform Knowledge",
    name_zh: "化科星",
    description_en: "Academic transformation, reputation",
    description_zh: "学业转化，名声地位",
    element: "wood",
    palace: "career"
  },
  {
    id: 26,
    name_en: "Transform Obstacle",
    name_zh: "化忌星",
    description_en: "Difficulty transformation, challenges",
    description_zh: "困难转化，挑战考验",
    element: "water",
    palace: "obstacle"
  },
  
  // 六吉星 (Six Lucky Stars)
  {
    id: 27,
    name_en: "Dragon Virtue",
    name_zh: "龙德星",
    description_en: "Dragon blessing, protection",
    description_zh: "龙之祝福，庇护保佑",
    element: "earth",
    palace: "fortune"
  },
  {
    id: 28,
    name_en: "Phoenix Pavilion",
    name_zh: "凤阁星",
    description_en: "Phoenix grace, elegance",
    description_zh: "凤凰恩典，优雅高贵",
    element: "metal",
    palace: "fortune"
  },
  {
    id: 29,
    name_en: "Red Phoenix",
    name_zh: "红鸾星",
    description_en: "Romance star, marriage luck",
    description_zh: "姻缘星，婚姻喜事",
    element: "fire",
    palace: "marriage"
  },
  {
    id: 30,
    name_en: "Heavenly Joy",
    name_zh: "天喜星",
    description_en: "Joy star, celebration",
    description_zh: "喜庆星，欢乐庆祝",
    element: "fire",
    palace: "fortune"
  },
  {
    id: 31,
    name_en: "Three Platforms",
    name_zh: "三台星",
    description_en: "Honor star, status",
    description_zh: "荣誉星，地位身份",
    element: "earth",
    palace: "career"
  },
  {
    id: 32,
    name_en: "Eight Seats",
    name_zh: "八座星",
    description_en: "Stability star, foundation",
    description_zh: "稳固星，根基扎实",
    element: "earth",
    palace: "foundation"
  },
  
  // 六煞星 (Six Unlucky Stars)
  {
    id: 33,
    name_en: "Fire Star",
    name_zh: "火星",
    description_en: "Impulse star, sudden events",
    description_zh: "冲动星，突发事件",
    element: "fire",
    palace: "obstacle"
  },
  {
    id: 34,
    name_en: "Ringing Star",
    name_zh: "铃星",
    description_en: "Alarm star, warnings",
    description_zh: "警钟星，警示提醒",
    element: "fire",
    palace: "obstacle"
  },
  {
    id: 35,
    name_en: "Sky Void",
    name_zh: "地空星",
    description_en: "Emptiness star, spiritual",
    description_zh: "虚空星，精神空灵",
    element: "fire",
    palace: "spirit"
  },
  {
    id: 36,
    name_en: "Earth Void",
    name_zh: "地劫星",
    description_en: "Loss star, letting go",
    description_zh: "损失星，放手舍弃",
    element: "fire",
    palace: "loss"
  },
  {
    id: 37,
    name_en: "Sky Punishment",
    name_zh: "擎羊星",
    description_en: "Conflict star, obstacles",
    description_zh: "冲突星，阻碍挫折",
    element: "metal",
    palace: "obstacle"
  },
  {
    id: 38,
    name_en: "Earth Punishment",
    name_zh: "陀罗星",
    description_en: "Delay star, procrastination",
    description_zh: "拖延星，迟滞不前",
    element: "metal",
    palace: "obstacle"
  },
  
  // 四化星 (Four Transformation Stars - Extended)
  {
    id: 39,
    name_en: "Prosperity Door",
    name_zh: "恩光星",
    description_en: "Grace and favor, blessings",
    description_zh: "恩泽光辉，福佑加持",
    element: "fire",
    palace: "fortune"
  },
  {
    id: 40,
    name_en: "Heaven Virtue",
    name_zh: "天贵星",
    description_en: "Noble support, elevation",
    description_zh: "贵人扶持，提升地位",
    element: "earth",
    palace: "career"
  },
  {
    id: 41,
    name_en: "Heavenly Talent",
    name_zh: "天才星",
    description_en: "Intelligence and creativity",
    description_zh: "聪慧才智，创造力强",
    element: "wood",
    palace: "intelligence"
  },
  {
    id: 42,
    name_en: "Heavenly Longevity",
    name_zh: "天寿星",
    description_en: "Longevity and health",
    description_zh: "长寿健康，福寿延年",
    element: "earth",
    palace: "health"
  },
  
  // 长生十二神 (Twelve Life Stages)
  {
    id: 43,
    name_en: "Longevity",
    name_zh: "长生",
    description_en: "Birth and beginning, new starts",
    description_zh: "出生开始，新的起点",
    element: "wood",
    palace: "beginning"
  },
  {
    id: 44,
    name_en: "Bathing",
    name_zh: "沐浴",
    description_en: "Purification and renewal",
    description_zh: "净化更新，洗涤心灵",
    element: "water",
    palace: "renewal"
  },
  {
    id: 45,
    name_en: "Crown Belt",
    name_zh: "冠带",
    description_en: "Coming of age, readiness",
    description_zh: "成年准备，蓄势待发",
    element: "wood",
    palace: "preparation"
  },
  {
    id: 46,
    name_en: "Official",
    name_zh: "临官",
    description_en: "Achievement and success",
    description_zh: "成就成功，事业有成",
    element: "fire",
    palace: "success"
  },
  {
    id: 47,
    name_en: "Prosperity",
    name_zh: "帝旺",
    description_en: "Peak power, zenith",
    description_zh: "巅峰力量，鼎盛时期",
    element: "fire",
    palace: "peak"
  },
  {
    id: 48,
    name_en: "Decline",
    name_zh: "衰",
    description_en: "Waning energy, rest",
    description_zh: "能量减退，休养生息",
    element: "earth",
    palace: "decline"
  },
  {
    id: 49,
    name_en: "Illness",
    name_zh: "病",
    description_en: "Weakness and healing",
    description_zh: "虚弱疗愈，养病调理",
    element: "earth",
    palace: "illness"
  },
  {
    id: 50,
    name_en: "Death",
    name_zh: "死",
    description_en: "Transformation and ending",
    description_zh: "转化结束，生命终点",
    element: "metal",
    palace: "ending"
  },
  {
    id: 51,
    name_en: "Tomb",
    name_zh: "墓",
    description_en: "Storage and hibernation",
    description_zh: "储藏冬眠，静待时机",
    element: "earth",
    palace: "storage"
  },
  {
    id: 52,
    name_en: "Extinction",
    name_zh: "绝",
    description_en: "Void and preparation for rebirth",
    description_zh: "虚无空寂，准备重生",
    element: "metal",
    palace: "void"
  },
  {
    id: 53,
    name_en: "Fetus",
    name_zh: "胎",
    description_en: "Conception and potential",
    description_zh: "孕育潜力，孕育新生",
    element: "water",
    palace: "potential"
  },
  {
    id: 54,
    name_en: "Nourishment",
    name_zh: "养",
    description_en: "Growth and nurturing",
    description_zh: "成长滋养，培育发展",
    element: "wood",
    palace: "growth"
  },
  
  // 博士十二神 (Twelve Scholar Stars)
  {
    id: 55,
    name_en: "Scholar",
    name_zh: "博士",
    description_en: "Wisdom and learning",
    description_zh: "智慧学识，博学多才",
    element: "wood",
    palace: "learning"
  },
  {
    id: 56,
    name_en: "Strength",
    name_zh: "力士",
    description_en: "Power and capability",
    description_zh: "力量能力，强大有力",
    element: "metal",
    palace: "strength"
  },
  {
    id: 57,
    name_en: "Dark",
    name_zh: "青龙",
    description_en: "Azure dragon, fortune",
    description_zh: "青龙守护，吉祥如意",
    element: "wood",
    palace: "fortune"
  },
  {
    id: 58,
    name_en: "Small",
    name_zh: "小耗",
    description_en: "Minor loss, small expenses",
    description_zh: "小额损耗，细微支出",
    element: "fire",
    palace: "loss"
  },
  {
    id: 59,
    name_en: "General",
    name_zh: "将军",
    description_en: "Leadership and command",
    description_zh: "领导指挥，将帅之才",
    element: "metal",
    palace: "leadership"
  },
  {
    id: 60,
    name_en: "Memorialist",
    name_zh: "奏书",
    description_en: "Communication and petitions",
    description_zh: "沟通请愿，上奏传达",
    element: "wood",
    palace: "communication"
  },
  {
    id: 61,
    name_en: "Flying Lian",
    name_zh: "飞廉",
    description_en: "Speed and agility",
    description_zh: "快速敏捷，迅速行动",
    element: "fire",
    palace: "speed"
  },
  {
    id: 62,
    name_en: "Happiness God",
    name_zh: "喜神",
    description_en: "Joy and celebrations",
    description_zh: "喜悦庆祝，喜事临门",
    element: "fire",
    palace: "joy"
  },
  {
    id: 63,
    name_en: "Sick Symbol",
    name_zh: "病符",
    description_en: "Health concerns, caution",
    description_zh: "健康关注，小心谨慎",
    element: "water",
    palace: "health"
  },
  {
    id: 64,
    name_en: "Great Expense",
    name_zh: "大耗",
    description_en: "Major loss, large expenses",
    description_zh: "重大损耗，大额支出",
    element: "fire",
    palace: "expense"
  },
  {
    id: 65,
    name_en: "Ambush",
    name_zh: "伏兵",
    description_en: "Hidden dangers, vigilance",
    description_zh: "潜在危险，保持警觉",
    element: "metal",
    palace: "danger"
  },
  {
    id: 66,
    name_en: "Official Talisman",
    name_zh: "官府",
    description_en: "Authority and regulations",
    description_zh: "权威规章，官方事务",
    element: "earth",
    palace: "authority"
  },
  
  // 流年神煞 (Annual Stars)
  {
    id: 67,
    name_en: "Year Virtue",
    name_zh: "岁德",
    description_en: "Annual blessing, good fortune",
    description_zh: "年度祝福，好运连连",
    element: "earth",
    palace: "blessing"
  },
  {
    id: 68,
    name_en: "Year Stem",
    name_zh: "岁干",
    description_en: "Annual stem energy",
    description_zh: "年干能量，天干之力",
    element: "wood",
    palace: "energy"
  },
  {
    id: 69,
    name_en: "Year Branch",
    name_zh: "岁支",
    description_en: "Annual branch influence",
    description_zh: "年支影响，地支作用",
    element: "earth",
    palace: "influence"
  },
  {
    id: 70,
    name_en: "Harmony Star",
    name_zh: "天德",
    description_en: "Heavenly virtue, peace",
    description_zh: "天之美德，和平安宁",
    element: "fire",
    palace: "peace"
  },
  {
    id: 71,
    name_en: "Moon Virtue",
    name_zh: "月德",
    description_en: "Monthly blessing, protection",
    description_zh: "月度祝福，护佑平安",
    element: "water",
    palace: "protection"
  }
];

// Get random cards
export function getRandomCards(count: number): DivinationCard[] {
  const shuffled = [...DIVINATION_CARDS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

// Get card by id
export function getCardById(id: number): DivinationCard | undefined {
  return DIVINATION_CARDS.find(card => card.id === id);
}
