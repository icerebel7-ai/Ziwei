// 紫微斗数卡牌数据结构

// 主星 - 39种组合，正逆共78种
export const MAIN_STARS = [
  // 紫微系
  { id: 'ziwei', name: '紫微', nameEn: 'Emperor', category: 'ziwei', element: '土' },
  { id: 'tianji', name: '天机', nameEn: 'Intelligence', category: 'ziwei', element: '木' },
  { id: 'taiyang', name: '太阳', nameEn: 'Sun', category: 'ziwei', element: '火' },
  { id: 'wuqu', name: '武曲', nameEn: 'Warrior', category: 'ziwei', element: '金' },
  { id: 'tiantong', name: '天同', nameEn: 'Harmony', category: 'ziwei', element: '水' },
  { id: 'lianzhen', name: '廉贞', nameEn: 'Integrity', category: 'ziwei', element: '火' },
  
  // 天府系
  { id: 'tianfu', name: '天府', nameEn: 'Treasury', category: 'tianfu', element: '土' },
  { id: 'taiyin', name: '太阴', nameEn: 'Moon', category: 'tianfu', element: '水' },
  { id: 'tanlang', name: '贪狼', nameEn: 'Greed', category: 'tianfu', element: '木' },
  { id: 'jumen', name: '巨门', nameEn: 'Gate', category: 'tianfu', element: '水' },
  { id: 'tianxiang', name: '天相', nameEn: 'Minister', category: 'tianfu', element: '水' },
  { id: 'tianliang', name: '天梁', nameEn: 'Roof', category: 'tianfu', element: '土' },
  { id: 'qisha', name: '七杀', nameEn: 'Seven Kills', category: 'tianfu', element: '金' },
  { id: 'pojun', name: '破军', nameEn: '破军', category: 'tianfu', element: '水' },
  
  // 组合星
  { id: 'ziwei_tianfu', name: '紫微天府', nameEn: 'Emperor Treasury', category: 'combo' },
  { id: 'ziwei_tanlang', name: '紫微贪狼', nameEn: 'Emperor Greed', category: 'combo' },
  { id: 'ziwei_tianxiang', name: '紫微天相', nameEn: 'Emperor Minister', category: 'combo' },
  { id: 'ziwei_qisha', name: '紫微七杀', nameEn: 'Emperor Seven Kills', category: 'combo' },
  { id: 'ziwei_pojun', name: '紫微破军', nameEn: 'Emperor Army', category: 'combo' },
  
  { id: 'tianji_taiyin', name: '天机太阴', nameEn: 'Intelligence Moon', category: 'combo' },
  { id: 'tianji_tianliang', name: '天机天梁', nameEn: 'Intelligence Roof', category: 'combo' },
  { id: 'tianji_jumen', name: '天机巨门', nameEn: 'Intelligence Gate', category: 'combo' },
  
  { id: 'taiyang_taiyin', name: '太阳太阴', nameEn: 'Sun Moon', category: 'combo' },
  { id: 'taiyang_tianliang', name: '太阳天梁', nameEn: 'Sun Roof', category: 'combo' },
  { id: 'taiyang_jumen', name: '太阳巨门', nameEn: 'Sun Gate', category: 'combo' },
  
  { id: 'wuqu_tianfu', name: '武曲天府', nameEn: 'Warrior Treasury', category: 'combo' },
  { id: 'wuqu_tanlang', name: '武曲贪狼', nameEn: 'Warrior Greed', category: 'combo' },
  { id: 'wuqu_tianxiang', name: '武曲天相', nameEn: 'Warrior Minister', category: 'combo' },
  { id: 'wuqu_qisha', name: '武曲七杀', nameEn: 'Warrior Seven Kills', category: 'combo' },
  { id: 'wuqu_pojun', name: '武曲破军', nameEn: 'Warrior Army', category: 'combo' },
  
  { id: 'tiantong_taiyin', name: '天同太阴', nameEn: 'Harmony Moon', category: 'combo' },
  { id: 'tiantong_tianliang', name: '天同天梁', nameEn: 'Harmony Roof', category: 'combo' },
  { id: 'tiantong_jumen', name: '天同巨门', nameEn: 'Harmony Gate', category: 'combo' },
  
  { id: 'lianzhen_tianfu', name: '廉贞天府', nameEn: 'Integrity Treasury', category: 'combo' },
  { id: 'lianzhen_tanlang', name: '廉贞贪狼', nameEn: 'Integrity Greed', category: 'combo' },
  { id: 'lianzhen_tianxiang', name: '廉贞天相', nameEn: 'Integrity Minister', category: 'combo' },
  { id: 'lianzhen_qisha', name: '廉贞七杀', nameEn: 'Integrity Seven Kills', category: 'combo' },
  { id: 'lianzhen_pojun', name: '廉贞破军', nameEn: 'Integrity Army', category: 'combo' },
  
  { id: 'tianfu_single', name: '天府独坐', nameEn: 'Treasury Alone', category: 'single' },
];

// 辅星 - 19种，正逆共38种
export const AUXILIARY_STARS = [
  { id: 'zuofu', name: '左辅', nameEn: 'Left Assistant', type: 'noble' },
  { id: 'youbi', name: '右弼', nameEn: 'Right Assistant', type: 'noble' },
  { id: 'wenchang', name: '文昌', nameEn: 'Literary Excellence', type: 'culture' },
  { id: 'wenqu', name: '文曲', nameEn: 'Literary Music', type: 'culture' },
  { id: 'tiankui', name: '天魁', nameEn: 'Heavenly Leader', type: 'noble' },
  { id: 'tianyue', name: '天钺', nameEn: 'Heavenly Halberd', type: 'noble' },
  { id: 'lucun', name: '禄存', nameEn: 'Wealth Storage', type: 'wealth' },
  { id: 'tianma', name: '天马', nameEn: 'Heavenly Horse', type: 'movement' },
  { id: 'qingyang', name: '擎羊', nameEn: 'Holding Goat', type: 'conflict' },
  { id: 'tuoluo', name: '陀罗', nameEn: 'Hump', type: 'conflict' },
  { id: 'huoxing', name: '火星', nameEn: 'Fire Star', type: 'aggressive' },
  { id: 'lingxing', name: '铃星', nameEn: 'Bell Star', type: 'aggressive' },
  { id: 'dijie', name: '地劫', nameEn: 'Earth Robbery', type: 'loss' },
  { id: 'dikong', name: '地空', nameEn: 'Earth Void', type: 'loss' },
  { id: 'tiankong', name: '天空', nameEn: 'Sky Void', type: 'loss' },
  { id: 'tianxing', name: '天刑', nameEn: 'Heavenly Punishment', type: 'discipline' },
  { id: 'hongluan', name: '红鸾', nameEn: 'Red Phoenix', type: 'romance' },
  { id: 'tianxi', name: '天喜', nameEn: 'Heavenly Joy', type: 'romance' },
  { id: 'huagai', name: '华盖', nameEn: 'Canopy', type: 'spiritual' },
];

// 十二长生 - 12种状态，正逆共24种
export const TWELVE_STAGES = [
  { id: 'changsheng', name: '长生', nameEn: 'Birth', order: 1, energy: 'rising' },
  { id: 'muyu', name: '沐浴', nameEn: 'Bathing', order: 2, energy: 'unstable' },
  { id: 'guandai', name: '冠带', nameEn: 'Crown', order: 3, energy: 'growing' },
  { id: 'linguan', name: '临官', nameEn: 'Official', order: 4, energy: 'strong' },
  { id: 'diwang', name: '帝旺', nameEn: 'Emperor', order: 5, energy: 'peak' },
  { id: 'shuai', name: '衰', nameEn: 'Decline', order: 6, energy: 'weakening' },
  { id: 'bing', name: '病', nameEn: 'Illness', order: 7, energy: 'weak' },
  { id: 'si', name: '死', nameEn: 'Death', order: 8, energy: 'ending' },
  { id: 'mu', name: '墓', nameEn: 'Tomb', order: 9, energy: 'stored' },
  { id: 'jue', name: '绝', nameEn: 'Extinction', order: 10, energy: 'minimal' },
  { id: 'tai', name: '胎', nameEn: 'Fetus', order: 11, energy: 'forming' },
  { id: 'yang', name: '养', nameEn: 'Nourishment', order: 12, energy: 'preparing' },
];

// 获取随机主星（包含正逆状态）
export function getRandomMainStar() {
  const star = MAIN_STARS[Math.floor(Math.random() * MAIN_STARS.length)];
  const reversed = Math.random() < 0.5;
  return { ...star, reversed };
}

// 获取随机辅星（包含正逆状态）
export function getRandomAuxiliaryStar() {
  const star = AUXILIARY_STARS[Math.floor(Math.random() * AUXILIARY_STARS.length)];
  const reversed = Math.random() < 0.5;
  return { ...star, reversed };
}

// 获取随机十二长生（包含正逆状态）
export function getRandomTwelveStage() {
  const stage = TWELVE_STAGES[Math.floor(Math.random() * TWELVE_STAGES.length)];
  const reversed = Math.random() < 0.5;
  return { ...stage, reversed };
}

// 抽取一组完整的占卜卡牌（主星+辅星+十二长生）
export function drawDivinationCards() {
  return {
    mainStar: getRandomMainStar(),
    auxiliaryStar: getRandomAuxiliaryStar(),
    twelveStage: getRandomTwelveStage(),
  };
}
