import { createContext, useContext } from 'react'
import { JA } from './ja'
import { ZH } from './zh'

export const LOCALES = {
  en: { label: 'English', lang: 'en', title: 'Suzhou Fanmao Textile — Performance Fabrics' },
  ja: { label: '日本語', lang: 'ja', title: '蘇州凡茂紡織 | 機能性生地' },
  zh: { label: '简体中文', lang: 'zh-CN', title: '苏州凡茂纺织 | 功能性面料' },
} as const

export type Locale = keyof typeof LOCALES
export type Translate = (message: string, values?: Record<string, number | string>) => string

const dictionaries: Partial<Record<Locale, Readonly<Record<string, string>>>> = { ja: JA, zh: ZH }

export function resolveLocale(value: string | null): Locale | undefined {
  return value && Object.hasOwn(LOCALES, value) ? value as Locale : undefined
}

export function translate(locale: Locale, message: string, values?: Record<string, number | string>) {
  const text = dictionaries[locale]?.[message] ?? message
  return values ? text.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token)) : text
}

export const LocaleContext = createContext<{
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Translate
} | null>(null)

export function useLocale() {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('LocaleProvider is missing')
  return value
}
