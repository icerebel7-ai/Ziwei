export type CardLayer = 'main' | 'auxiliary' | 'stage'

export interface Card {
  id: string
  nameZh: string
  nameEn: string
  layer: CardLayer
  image: string
  gradient: string
  quantityValue?: number
}

export interface DrawnCard {
  card: Card
  isReversed: boolean
}

export interface StarInput {
  main_star_id: string
  main_stars: string
  main_stars_position: string
  support_star_id: string
  support_stars: string
  support_stars_position: string
  life_stage_id: string
  life_stage: string
  stage_star_position: string
}

// === 第一层：主星（39张） ===
export const mainCards: Card[] = [
  // --- 紫微系（6张） ---
  { id: 'ziwei', nameZh: '紫微', nameEn: 'Emperor Star', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei.webp', gradient: 'from-purple-600 via-purple-700 to-indigo-800' },
  { id: 'ziwei-qisha', nameZh: '紫微·七杀', nameEn: 'Emperor & Seven Killings', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei-qisha.webp', gradient: 'from-purple-700 via-red-800 to-purple-900' },
  { id: 'ziwei-tianfu', nameZh: '紫微·天府', nameEn: 'Emperor & Heavenly Treasury', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei-tianfu.webp', gradient: 'from-purple-600 via-amber-700 to-purple-800' },
  { id: 'ziwei-tianxiang', nameZh: '紫微·天相', nameEn: 'Emperor & Minister', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei-tianxiang.webp', gradient: 'from-purple-600 via-indigo-600 to-violet-800' },
  { id: 'ziwei-pojun', nameZh: '紫微·破军', nameEn: 'Emperor & Army Breaker', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei-pojun.webp', gradient: 'from-purple-700 via-gray-800 to-slate-900' },
  { id: 'ziwei-tanlang', nameZh: '紫微·贪狼', nameEn: 'Emperor & Greedy Wolf', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/ziwei-tanlang.webp', gradient: 'from-purple-600 via-pink-700 to-purple-800' },
  // --- 天机系（4张） ---
  { id: 'tianji', nameZh: '天机', nameEn: 'Celestial Engine', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianji.webp', gradient: 'from-blue-500 via-cyan-600 to-blue-700' },
  { id: 'tianji-taiyin', nameZh: '天机·太阴', nameEn: 'Celestial Engine & Moon', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianji-taiyin.webp', gradient: 'from-blue-600 via-slate-500 to-blue-800' },
  { id: 'tianji-tianliang', nameZh: '天机·天梁', nameEn: 'Celestial Engine & Pillar', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianji-tianliang.webp', gradient: 'from-blue-500 via-amber-600 to-blue-700' },
  { id: 'tianji-jumen', nameZh: '天机·巨门', nameEn: 'Celestial Engine & Giant Gate', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianji-jumen.webp', gradient: 'from-blue-600 via-stone-600 to-blue-800' },
  // --- 太阳系（4张） ---
  { id: 'taiyang', nameZh: '太阳', nameEn: 'Solar Star', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/taiyang.webp', gradient: 'from-yellow-400 via-amber-500 to-orange-500' },
  { id: 'taiyang-taiyin', nameZh: '太阳·太阴', nameEn: 'Solar & Lunar', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/taiyang-taiyin.webp', gradient: 'from-yellow-500 via-gray-500 to-slate-700' },
  { id: 'taiyang-jumen', nameZh: '太阳·巨门', nameEn: 'Solar & Giant Gate', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/taiyang-jumen.webp', gradient: 'from-yellow-500 via-stone-600 to-amber-700' },
  { id: 'taiyang-tianliang', nameZh: '太阳·天梁', nameEn: 'Solar Star & Heavenly Pillar', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/taiyang-tianliang.webp', gradient: 'from-yellow-400 via-amber-600 to-yellow-700' },
  // --- 武曲系（6张） ---
  { id: 'wuqu', nameZh: '武曲', nameEn: 'Martial Melody', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu.webp', gradient: 'from-slate-500 via-gray-600 to-slate-700' },
  { id: 'wuqu-qisha', nameZh: '武曲·七杀', nameEn: 'Martial & Seven Killings', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu-qisha.webp', gradient: 'from-slate-600 via-red-700 to-gray-800' },
  { id: 'wuqu-tanlang', nameZh: '武曲·贪狼', nameEn: 'Martial & Greedy Wolf', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu-tanlang.webp', gradient: 'from-slate-500 via-pink-600 to-gray-700' },
  { id: 'wuqu-tianfu', nameZh: '武曲·天府', nameEn: 'Martial & Heavenly Treasury', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu-tianfu.webp', gradient: 'from-slate-500 via-amber-600 to-gray-700' },
  { id: 'wuqu-tianxiang', nameZh: '武曲·天相', nameEn: 'Martial & Heavenly Minister', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu-tianxiang.webp', gradient: 'from-slate-500 via-indigo-600 to-gray-700' },
  { id: 'wuqu-pojun', nameZh: '武曲·破军', nameEn: 'Martial & Army Breaker', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wuqu-pojun.webp', gradient: 'from-slate-600 via-gray-800 to-slate-900' },
  // --- 天同系（4张） ---
  { id: 'tiantong', nameZh: '天同', nameEn: 'Celestial Unity', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tiantong.webp', gradient: 'from-teal-400 via-emerald-500 to-teal-600' },
  { id: 'tiantong-taiyin', nameZh: '天同·太阴', nameEn: 'Celestial Unity & Moon', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tiantong-taiyin.webp', gradient: 'from-teal-400 via-slate-500 to-teal-700' },
  { id: 'tiantong-tianliang', nameZh: '天同·天梁', nameEn: 'Celestial Unity & Pillar', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tiantong-tianliang.webp', gradient: 'from-teal-400 via-amber-500 to-teal-600' },
  { id: 'tiantong-jumen', nameZh: '天同·巨门', nameEn: 'Celestial Unity & Giant Gate', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tiantong-jumen.webp', gradient: 'from-teal-500 via-stone-600 to-teal-700' },
  // --- 廉贞系（6张） ---
  { id: 'lianzhen', nameZh: '廉贞', nameEn: 'Pure Virtue', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen.webp', gradient: 'from-red-500 via-rose-600 to-red-600' },
  { id: 'lianzhen-qisha', nameZh: '廉贞·七杀', nameEn: 'Pure Virtue & Seven Killings', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen-qisha.webp', gradient: 'from-red-600 via-red-800 to-rose-900' },
  { id: 'lianzhen-pojun', nameZh: '廉贞·破军', nameEn: 'Pure Virtue & Army Breaker', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen-pojun.webp', gradient: 'from-red-600 via-gray-800 to-slate-900' },
  { id: 'lianzhen-tanlang', nameZh: '廉贞·贪狼', nameEn: 'Pure Virtue & Greedy Wolf', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen-tanlang.webp', gradient: 'from-red-500 via-pink-600 to-rose-700' },
  { id: 'lianzhen-tianfu', nameZh: '廉贞·天府', nameEn: 'Pure Virtue & Heavenly Treasury', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen-tianfu.webp', gradient: 'from-red-500 via-amber-600 to-red-700' },
  { id: 'lianzhen-tianxiang', nameZh: '廉贞·天相', nameEn: 'Pure Virtue & Minister', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lianzhen-tianxiang.webp', gradient: 'from-red-500 via-indigo-600 to-rose-700' },
  // --- 独立星（8张）+ 空宫（1张） ---
  { id: 'tianfu', nameZh: '天府', nameEn: 'Heavenly Treasury', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianfu.webp', gradient: 'from-orange-500 via-amber-600 to-orange-600' },
  { id: 'taiyin', nameZh: '太阴', nameEn: 'Lunar Star', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/taiyin.webp', gradient: 'from-sky-300 via-slate-400 to-gray-500' },
  { id: 'tanlang', nameZh: '贪狼', nameEn: 'Greedy Wolf', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tanlang.webp', gradient: 'from-pink-500 via-rose-600 to-pink-600' },
  { id: 'jumen', nameZh: '巨门', nameEn: 'Giant Gate', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/jumen.webp', gradient: 'from-stone-500 via-zinc-600 to-stone-600' },
  { id: 'tianxiang', nameZh: '天相', nameEn: 'Heavenly Minister', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianxiang.webp', gradient: 'from-indigo-400 via-violet-500 to-indigo-600' },
  { id: 'tianliang', nameZh: '天梁', nameEn: 'Heavenly Pillar', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianliang.webp', gradient: 'from-yellow-600 via-amber-700 to-yellow-700' },
  { id: 'qisha', nameZh: '七杀', nameEn: 'Seven Killings', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/qisha.webp', gradient: 'from-red-700 via-red-800 to-rose-900' },
  { id: 'pojun', nameZh: '破军', nameEn: 'Army Breaker', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/pojun.webp', gradient: 'from-gray-700 via-slate-800 to-gray-900' },
  { id: 'konggong', nameZh: '空宫', nameEn: 'Empty Palace', layer: 'main', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/konggong.webp', gradient: 'from-gray-400 via-gray-500 to-gray-600' },
]

// === 第二层：辅星 + 四化（19张） ===
export const auxiliaryCards: Card[] = [
  // --- 辅星（15张） ---
  { id: 'zuofu', nameZh: '左辅', nameEn: 'Left Assistant', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/zuofu.webp', gradient: 'from-lime-400 via-green-500 to-lime-500' },
  { id: 'youbi', nameZh: '右弼', nameEn: 'Right Aide', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/youbi.webp', gradient: 'from-blue-400 via-sky-500 to-blue-500' },
  { id: 'wenchang', nameZh: '文昌', nameEn: 'Literary Grace', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wenchang.webp', gradient: 'from-green-400 via-emerald-500 to-green-600' },
  { id: 'wenqu', nameZh: '文曲', nameEn: 'Literary Arts', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/wenqu.webp', gradient: 'from-cyan-400 via-teal-500 to-cyan-600' },
  { id: 'tiankui', nameZh: '天魁', nameEn: 'Heavenly Nobleman', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tiankui.webp', gradient: 'from-amber-400 via-orange-500 to-amber-500' },
  { id: 'tianyue', nameZh: '天钺', nameEn: 'Heavenly Benefactor', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianyue.webp', gradient: 'from-sky-500 via-blue-600 to-sky-600' },
  { id: 'lucun', nameZh: '禄存', nameEn: 'Star of Prosperity', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lucun.webp', gradient: 'from-yellow-400 via-amber-500 to-yellow-600' },
  { id: 'qingyang', nameZh: '擎羊', nameEn: "Ram's Blade", layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/qingyang.webp', gradient: 'from-red-500 via-orange-600 to-red-700' },
  { id: 'tuoluo', nameZh: '陀罗', nameEn: 'Tumbling Wheel', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tuoluo.webp', gradient: 'from-stone-500 via-gray-600 to-stone-700' },
  { id: 'huoxing', nameZh: '火星', nameEn: 'Fire Star', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/huoxing.webp', gradient: 'from-orange-500 via-red-600 to-orange-700' },
  { id: 'lingxing', nameZh: '铃星', nameEn: 'Bell Star', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/lingxing.webp', gradient: 'from-violet-500 via-purple-600 to-violet-700' },
  { id: 'tianxing', nameZh: '天刑', nameEn: 'Celestial Punishment', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tianxing.webp', gradient: 'from-red-600 via-rose-700 to-red-800' },
  { id: 'yinsha', nameZh: '阴煞', nameEn: 'Yin Shadow', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/yinsha.webp', gradient: 'from-gray-700 via-slate-800 to-gray-900' },
  { id: 'kongjie', nameZh: '空劫', nameEn: 'Void & Plunder', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/kongjie.webp', gradient: 'from-indigo-600 via-gray-700 to-slate-800' },
  { id: 'hongluan-tianxi', nameZh: '红鸾·天喜', nameEn: 'Red Phoenix & Heavenly Joy', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/hongluan-tianxi.webp', gradient: 'from-pink-400 via-rose-500 to-pink-600' },
  // --- 四化（4张） ---
  { id: 'hualu', nameZh: '化禄', nameEn: 'Transform Fortune', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/hualu.webp', gradient: 'from-green-500 via-emerald-600 to-green-700' },
  { id: 'huaquan', nameZh: '化权', nameEn: 'Transform Power', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/huaquan.webp', gradient: 'from-red-500 via-rose-600 to-red-700' },
  { id: 'huake', nameZh: '化科', nameEn: 'Transform Wisdom', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/huake.webp', gradient: 'from-blue-500 via-indigo-600 to-blue-700' },
  { id: 'huaji', nameZh: '化忌', nameEn: 'Transform Obstruction', layer: 'auxiliary', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/huaji.webp', gradient: 'from-gray-600 via-slate-700 to-gray-800' },
]

// === 第三层：十二长生（12张） ===
export const stageCards: Card[] = [
  { id: 'changsheng', nameZh: '长生', nameEn: 'Birth', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/changsheng.webp', gradient: 'from-emerald-400 via-green-500 to-emerald-600', quantityValue: 1 },
  { id: 'muyu', nameZh: '沐浴', nameEn: 'Cleansing', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/muyu.webp', gradient: 'from-cyan-400 via-sky-500 to-cyan-600', quantityValue: 2 },
  { id: 'guandai', nameZh: '冠带', nameEn: 'Coming of Age', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/guandai.webp', gradient: 'from-blue-400 via-indigo-500 to-blue-600', quantityValue: 3 },
  { id: 'linguan', nameZh: '临官', nameEn: 'Rising to Office', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/linguan.webp', gradient: 'from-indigo-400 via-violet-500 to-indigo-600', quantityValue: 4 },
  { id: 'diwang', nameZh: '帝旺', nameEn: 'Imperial Peak', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/diwang.webp', gradient: 'from-amber-400 via-yellow-500 to-amber-600', quantityValue: 5 },
  { id: 'shuai', nameZh: '衰', nameEn: 'Decline', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/shuai.webp', gradient: 'from-stone-400 via-gray-500 to-stone-600', quantityValue: 6 },
  { id: 'bing', nameZh: '病', nameEn: 'Illness', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/bing.webp', gradient: 'from-yellow-600 via-amber-700 to-yellow-800', quantityValue: 7 },
  { id: 'si', nameZh: '死', nameEn: 'Death', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/si.webp', gradient: 'from-gray-600 via-slate-700 to-gray-800', quantityValue: 8 },
  { id: 'mu', nameZh: '墓', nameEn: 'Burial', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/mu.webp', gradient: 'from-stone-600 via-zinc-700 to-stone-800', quantityValue: 9 },
  { id: 'jue', nameZh: '绝', nameEn: 'Extinction', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/jue.webp', gradient: 'from-slate-700 via-gray-800 to-slate-900', quantityValue: 10 },
  { id: 'tai', nameZh: '胎', nameEn: 'Conception', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/tai.webp', gradient: 'from-rose-300 via-pink-400 to-rose-500', quantityValue: 11 },
  { id: 'yang', nameZh: '养', nameEn: 'Nurturing', layer: 'stage', image: 'https://mpcrbdljwxnpqlddhdbn.supabase.co/storage/v1/object/public/cards/yang.webp', gradient: 'from-teal-300 via-emerald-400 to-teal-500', quantityValue: 12 },
]

// === 全部卡牌 ===
export const cards: Card[] = [...mainCards, ...auxiliaryCards, ...stageCards]

// === 工具函数 ===

export const getCardById = (id: string): Card | undefined => {
  return cards.find(card => card.id === id)
}

export const parseStoredDrawnCard = (raw: string): DrawnCard | undefined => {
  const separatorIndex = Math.max(raw.lastIndexOf(':'), raw.lastIndexOf('：'))
  const cardReference = (separatorIndex >= 0 ? raw.slice(0, separatorIndex) : raw).trim()
  const storedPosition = (separatorIndex >= 0 ? raw.slice(separatorIndex + 1) : '').trim().toLowerCase()
  const card = cards.find(candidate =>
    candidate.id === cardReference ||
    candidate.nameZh === cardReference ||
    candidate.nameEn.toLowerCase() === cardReference.toLowerCase()
  )

  if (!card) return undefined

  return {
    card,
    isReversed: storedPosition === 'reversed' || storedPosition === '逆位',
  }
}

export const getCardsByLayer = (layer: CardLayer): Card[] => {
  return cards.filter(card => card.layer === layer)
}

export const drawCards = (): DrawnCard[] => {
  const pick = (pool: Card[]): DrawnCard => {
    const card = pool[Math.floor(Math.random() * pool.length)]
    const isReversed = Math.random() < 0.5
    return { card, isReversed }
  }

  return [
    pick(mainCards),
    pick(auxiliaryCards),
    pick(stageCards),
  ]
}

export const buildStarInput = (drawn: DrawnCard[]): StarInput => {
  const pos = (d: DrawnCard) => d.isReversed ? '逆位' : '正位'
  return {
    main_star_id: drawn[0].card.id,
    main_stars: drawn[0].card.nameZh,
    main_stars_position: pos(drawn[0]),
    support_star_id: drawn[1].card.id,
    support_stars: drawn[1].card.nameZh,
    support_stars_position: pos(drawn[1]),
    life_stage_id: drawn[2].card.id,
    life_stage: drawn[2].card.nameZh,
    stage_star_position: pos(drawn[2]),
  }
}

// === 兼容旧接口（过渡期使用） ===

export const getRandomCards = (_count: number = 3): Card[] => {
  const drawn = drawCards()
  return drawn.map(d => d.card)
}

export const getCardsByCategory = (category: string): Card[] => {
  return cards.filter(card => card.layer === category)
}

export const getMajorStars = (): Card[] => {
  return mainCards
}
