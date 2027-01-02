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

export type Translator = (key: TranslationKey) => string

export function formatTranslation(text: string, ...values: (string | number)[]) {
  return text.replace(/\{(\d+)\}/g, (_, index) => String(values[index]))
}
