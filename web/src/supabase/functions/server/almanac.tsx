// 老黄历（Chinese Almanac）数据和计算工具

// 天干 (Heavenly Stems)
const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const HEAVENLY_STEMS_EN = ['Jia', 'Yi', 'Bing', 'Ding', 'Wu', 'Ji', 'Geng', 'Xin', 'Ren', 'Gui'];

// 地支 (Earthly Branches)
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const EARTHLY_BRANCHES_EN = ['Zi', 'Chou', 'Yin', 'Mao', 'Chen', 'Si', 'Wu', 'Wei', 'Shen', 'You', 'Xu', 'Hai'];

// 生肖 (Zodiac Animals)
const ZODIAC_ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const ZODIAC_ANIMALS_EN = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];

// 五行 (Five Elements)
const FIVE_ELEMENTS = ['木', '火', '土', '金', '水'];
const FIVE_ELEMENTS_EN = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'];

// 宜忌事项
const AUSPICIOUS_ACTIVITIES = [
  { zh: '祭祀', en: 'Worship' },
  { zh: '祈福', en: 'Pray for Blessings' },
  { zh: '求嗣', en: 'Seek Offspring' },
  { zh: '开光', en: 'Consecration' },
  { zh: '出行', en: 'Travel' },
  { zh: '解除', en: 'Remove Obstacles' },
  { zh: '理髮', en: 'Haircut' },
  { zh: '嫁娶', en: 'Marriage' },
  { zh: '移徙', en: 'Move House' },
  { zh: '安床', en: 'Install Bed' },
  { zh: '开市', en: 'Open Business' },
  { zh: '交易', en: 'Trade' },
  { zh: '立券', en: 'Sign Contracts' },
  { zh: '纳财', en: 'Collect Money' },
  { zh: '栽种', en: 'Plant' },
  { zh: '破土', en: 'Break Ground' },
  { zh: '安葬', en: 'Burial' },
  { zh: '修造', en: 'Renovation' },
  { zh: '动土', en: 'Groundbreaking' },
  { zh: '求医', en: 'Seek Medical Help' },
  { zh: '会亲友', en: 'Meet Friends' },
  { zh: '入学', en: 'Start School' },
  { zh: '纳采', en: 'Betrothal Gifts' },
  { zh: '订盟', en: 'Make Alliance' },
];

const INAUSPICIOUS_ACTIVITIES = [
  { zh: '动土', en: 'Groundbreaking' },
  { zh: '破土', en: 'Break Ground' },
  { zh: '安葬', en: 'Burial' },
  { zh: '开市', en: 'Open Business' },
  { zh: '嫁娶', en: 'Marriage' },
  { zh: '移徙', en: 'Move House' },
  { zh: '出行', en: 'Travel' },
  { zh: '修造', en: 'Renovation' },
  { zh: '动土', en: 'Groundbreaking' },
  { zh: '栽种', en: 'Plant' },
  { zh: '伐木', en: 'Cut Trees' },
  { zh: '作灶', en: 'Build Kitchen' },
  { zh: '入宅', en: 'Enter House' },
];

// 方位
const DIRECTIONS = ['东', '南', '西', '北', '东北', '东南', '西北', '西南', '中'];
const DIRECTIONS_EN = ['East', 'South', 'West', 'North', 'Northeast', 'Southeast', 'Northwest', 'Southwest', 'Center'];

// 十二时辰
const HOURS = [
  { zh: '子时', en: 'Zi (23:00-01:00)', time: '23:00-01:00' },
  { zh: '丑时', en: 'Chou (01:00-03:00)', time: '01:00-03:00' },
  { zh: '寅时', en: 'Yin (03:00-05:00)', time: '03:00-05:00' },
  { zh: '卯时', en: 'Mao (05:00-07:00)', time: '05:00-07:00' },
  { zh: '辰时', en: 'Chen (07:00-09:00)', time: '07:00-09:00' },
  { zh: '巳时', en: 'Si (09:00-11:00)', time: '09:00-11:00' },
  { zh: '午时', en: 'Wu (11:00-13:00)', time: '11:00-13:00' },
  { zh: '未时', en: 'Wei (13:00-15:00)', time: '13:00-15:00' },
  { zh: '申时', en: 'Shen (15:00-17:00)', time: '15:00-17:00' },
  { zh: '酉时', en: 'You (17:00-19:00)', time: '17:00-19:00' },
  { zh: '戌时', en: 'Xu (19:00-21:00)', time: '19:00-21:00' },
  { zh: '亥时', en: 'Hai (21:00-23:00)', time: '21:00-23:00' },
];

// 计算天干地支
export function getStemBranch(date: Date) {
  // 以1900年1月1日为基准，甲子日
  const baseDate = new Date(1900, 0, 1);
  const daysDiff = Math.floor((date.getTime() - baseDate.getTime()) / (1000 * 60 * 60 * 24));
  
  const stemIndex = (daysDiff + 10) % 10;
  const branchIndex = (daysDiff + 0) % 12;
  
  return {
    stem: HEAVENLY_STEMS[stemIndex],
    stemEn: HEAVENLY_STEMS_EN[stemIndex],
    branch: EARTHLY_BRANCHES[branchIndex],
    branchEn: EARTHLY_BRANCHES_EN[branchIndex],
    zodiac: ZODIAC_ANIMALS[branchIndex],
    zodiacEn: ZODIAC_ANIMALS_EN[branchIndex],
  };
}

// 生成当日宜忌
export function getDailyActivities(date: Date) {
  const dayOfYear = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
  
  // 使用日期作为种子，生成伪随机但固定的宜忌事项
  const seed = date.getDate() + date.getMonth() * 31 + date.getFullYear();
  
  // 选择3-5个宜做的事
  const auspiciousCount = 3 + (seed % 3);
  const auspicious = [];
  for (let i = 0; i < auspiciousCount; i++) {
    const index = (seed + i * 7) % AUSPICIOUS_ACTIVITIES.length;
    if (!auspicious.find(a => a.zh === AUSPICIOUS_ACTIVITIES[index].zh)) {
      auspicious.push(AUSPICIOUS_ACTIVITIES[index]);
    }
  }
  
  // 选择2-4个忌做的事
  const inauspiciousCount = 2 + (seed % 3);
  const inauspicious = [];
  for (let i = 0; i < inauspiciousCount; i++) {
    const index = (seed + i * 11) % INAUSPICIOUS_ACTIVITIES.length;
    if (!inauspicious.find(a => a.zh === INAUSPICIOUS_ACTIVITIES[index].zh)) {
      inauspicious.push(INAUSPICIOUS_ACTIVITIES[index]);
    }
  }
  
  return { auspicious, inauspicious };
}

// 计算财神方位
export function getWealthGodDirection(date: Date) {
  const stemBranch = getStemBranch(date);
  const stemIndex = HEAVENLY_STEMS.indexOf(stemBranch.stem);
  
  const directionIndex = stemIndex % DIRECTIONS.length;
  return {
    direction: DIRECTIONS[directionIndex],
    directionEn: DIRECTIONS_EN[directionIndex],
  };
}

// 计算喜神方位
export function getJoyGodDirection(date: Date) {
  const stemBranch = getStemBranch(date);
  const stemIndex = HEAVENLY_STEMS.indexOf(stemBranch.stem);
  
  const directionIndex = (stemIndex + 3) % DIRECTIONS.length;
  return {
    direction: DIRECTIONS[directionIndex],
    directionEn: DIRECTIONS_EN[directionIndex],
  };
}

// 计算福神方位
export function getBlessingGodDirection(date: Date) {
  const stemBranch = getStemBranch(date);
  const stemIndex = HEAVENLY_STEMS.indexOf(stemBranch.stem);
  
  const directionIndex = (stemIndex + 6) % DIRECTIONS.length;
  return {
    direction: DIRECTIONS[directionIndex],
    directionEn: DIRECTIONS_EN[directionIndex],
  };
}

// 计算冲煞
export function getConflict(date: Date) {
  const stemBranch = getStemBranch(date);
  const branchIndex = EARTHLY_BRANCHES.indexOf(stemBranch.branch);
  
  // 对冲的生肖
  const conflictIndex = (branchIndex + 6) % 12;
  const conflictZodiac = ZODIAC_ANIMALS[conflictIndex];
  const conflictZodiacEn = ZODIAC_ANIMALS_EN[conflictIndex];
  
  // 煞方向
  const shaDirection = DIRECTIONS[branchIndex % DIRECTIONS.length];
  const shaDirectionEn = DIRECTIONS_EN[branchIndex % DIRECTIONS.length];
  
  return {
    zodiac: conflictZodiac,
    zodiacEn: conflictZodiacEn,
    direction: shaDirection,
    directionEn: shaDirectionEn,
  };
}

// 计算时辰吉凶
export function getHourlyFortune(date: Date) {
  const dayOfYear = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
  
  return HOURS.map((hour, index) => {
    const isAuspicious = (dayOfYear + index) % 3 !== 0;
    return {
      ...hour,
      auspicious: isAuspicious,
    };
  });
}

// 生成完整的老黄历信息
export function getChineseAlmanac(date: Date, language: 'zh' | 'en' = 'zh') {
  const stemBranch = getStemBranch(date);
  const activities = getDailyActivities(date);
  const wealthGod = getWealthGodDirection(date);
  const joyGod = getJoyGodDirection(date);
  const blessingGod = getBlessingGodDirection(date);
  const conflict = getConflict(date);
  const hourlyFortune = getHourlyFortune(date);
  
  // 农历日期（简化版，实际应该使用完整的农历计算）
  const lunarDay = (date.getDate() + 10) % 30 + 1;
  
  if (language === 'zh') {
    return {
      date: date.toISOString().split('T')[0],
      ganZhi: `${stemBranch.stem}${stemBranch.branch}`,
      zodiac: stemBranch.zodiac,
      lunar: `农历${lunarDay}`,
      auspicious: activities.auspicious.map(a => a.zh),
      inauspicious: activities.inauspicious.map(a => a.zh),
      wealthGod: wealthGod.direction,
      joyGod: joyGod.direction,
      blessingGod: blessingGod.direction,
      conflict: `冲${conflict.zodiac}`,
      sha: `煞${conflict.direction}`,
      hourlyFortune: hourlyFortune.map(h => ({
        time: h.zh,
        auspicious: h.auspicious ? '吉' : '凶',
      })),
      summary: generateSummary(stemBranch, activities, wealthGod, conflict, 'zh'),
    };
  } else {
    return {
      date: date.toISOString().split('T')[0],
      ganZhi: `${stemBranch.stemEn}-${stemBranch.branchEn}`,
      zodiac: stemBranch.zodiacEn,
      lunar: `Lunar Day ${lunarDay}`,
      auspicious: activities.auspicious.map(a => a.en),
      inauspicious: activities.inauspicious.map(a => a.en),
      wealthGod: wealthGod.directionEn,
      joyGod: joyGod.directionEn,
      blessingGod: blessingGod.directionEn,
      conflict: `Conflict with ${conflict.zodiacEn}`,
      sha: `Sha Direction: ${conflict.directionEn}`,
      hourlyFortune: hourlyFortune.map(h => ({
        time: h.en,
        auspicious: h.auspicious ? 'Auspicious' : 'Inauspicious',
      })),
      summary: generateSummary(stemBranch, activities, wealthGod, conflict, 'en'),
    };
  }
}

function generateSummary(stemBranch: any, activities: any, wealthGod: any, conflict: any, language: 'zh' | 'en') {
  if (language === 'zh') {
    return `今日为${stemBranch.stem}${stemBranch.branch}日，生肖属${stemBranch.zodiac}。

【宜】${activities.auspicious.slice(0, 5).map((a: any) => a.zh).join('、')}
今日适合从事这些活动，顺应天时，事半功倍。

【忌】${activities.inauspicious.slice(0, 3).map((a: any) => a.zh).join('、')}
这些事项今日不宜进行，以免招致不顺。

财神方位在${wealthGod.direction}方，求财办事宜面向此方。冲${conflict.zodiac}，属${conflict.zodiac}者今日宜谨慎行事，避免重大决策。`;
  } else {
    return `Today is ${stemBranch.stemEn}-${stemBranch.branchEn} day, zodiac ${stemBranch.zodiacEn}.

【Auspicious】${activities.auspicious.slice(0, 5).map((a: any) => a.en).join(', ')}
These activities are favorable today, aligning with cosmic energy for better results.

【Inauspicious】${activities.inauspicious.slice(0, 3).map((a: any) => a.en).join(', ')}
Avoid these activities today to prevent unfavorable outcomes.

Wealth God is in the ${wealthGod.directionEn} direction. Those born in the year of ${conflict.zodiacEn} should be cautious and avoid major decisions today.`;
  }
}