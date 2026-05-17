export type { Language, Translations, TranslationKey } from './types'
export { zh } from './zh'
export { en } from './en'

import type { Language, Translations, TranslationKey } from './types'
import { zh } from './zh'
import { en } from './en'

export const translations: Record<Language, Translations> = { zh, en }

export const getTranslation = (language: Language): Translations => {
  return translations[language]
}

export const t = (language: Language, path: TranslationKey): string => {
  const keys = path.split('.')
  let result: unknown = translations[language]

  for (const key of keys) {
    if (result && typeof result === 'object' && key in result) {
      result = (result as Record<string, unknown>)[key]
    } else {
      return path
    }
  }

  return typeof result === 'string' ? result : path
}

export const cardTranslations = {
  cards: {
    zixuan: { name: { zh: '紫微星', en: 'Zi Xuan' }, description: { zh: '帝王之星', en: 'Emperor Star' } },
    tianji: { name: { zh: '天机星', en: 'Tian Ji' }, description: { zh: '智慧之星', en: 'Cleverness Star' } },
    taiyang: { name: { zh: '太阳星', en: 'Tai Yang' }, description: { zh: '太阳之星', en: 'Sun Star' } },
    wuqu: { name: { zh: '武曲星', en: 'Wu Qu' }, description: { zh: '刚毅之星', en: 'Military Star' } },
    tiantong: { name: { zh: '天同星', en: 'Tian Tong' }, description: { zh: '福禄之星', en: 'Harmony Star' } },
    lianzhen: { name: { zh: '廉贞星', en: 'Lian Zhen' }, description: { zh: '囚星', en: 'Punishment Star' } },
    tianfu: { name: { zh: '天府星', en: 'Tian Fu' }, description: { zh: '府相之星', en: 'Wealth Star' } },
    taiyin: { name: { zh: '太阴星', en: 'Tai Yin' }, description: { zh: '月亮之星', en: 'Moon Star' } },
    tanlang: { name: { zh: '贪狼星', en: 'Tan Lang' }, description: { zh: '欲望之星', en: 'Greedy Wolf' } },
    jumen: { name: { zh: '巨门星', en: 'Ju Men' }, description: { zh: '暗星', en: 'Giant Gate' } },
    tianxiang: { name: { zh: '天相星', en: 'Tian Xiang' }, description: { zh: '印星', en: 'Minister Star' } },
    tianliang: { name: { zh: '天梁星', en: 'Tian Liang' }, description: { zh: '荫星', en: 'Roof Beam' } },
    qisha: { name: { zh: '七杀星', en: 'Qi Sha' }, description: { zh: '将星', en: 'Seven Killings' } },
    pojun: { name: { zh: '破军星', en: 'Po Jun' }, description: { zh: '耗星', en: 'Broken Army' } },
    wenchang: { name: { zh: '文昌星', en: 'Wen Chang' }, description: { zh: '文桂星', en: 'Civil Glory' } },
    wenqu: { name: { zh: '文曲星', en: 'Wen Qu' }, description: { zh: '文魁星', en: 'Literary Comet' } },
    zuofu: { name: { zh: '左辅星', en: 'Zuo Fu' }, description: { zh: '助星', en: 'Left Assistant' } },
    youbi: { name: { zh: '右弼星', en: 'You Bi' }, description: { zh: '护星', en: 'Right Guard' } },
    tiankui: { name: { zh: '天魁星', en: 'Tian Kui' }, description: { zh: '魁星', en: 'Heaven Crest' } },
    tianyue: { name: { zh: '天钺星', en: 'Tian Yue' }, description: { zh: '钺星', en: 'Heaven Bond' } },
  }
}
