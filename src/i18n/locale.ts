import { createContext, useContext } from 'react'
import { JA } from './ja'

export type Locale = 'en' | 'ja'
export type Translate = (message: string, values?: Record<string, number | string>) => string

export function translate(locale: Locale, message: string, values?: Record<string, number | string>) {
  const text = locale === 'ja' ? JA[message] ?? message : message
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
