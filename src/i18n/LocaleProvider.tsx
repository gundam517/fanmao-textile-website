import { useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LocaleContext, translate } from './locale'
import type { Locale, Translate } from './locale'

const STORAGE_KEY = 'fanmao-language'

function storedLocale(): Locale {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'ja' ? 'ja' : 'en'
  } catch {
    return 'en'
  }
}

const titles = {
  en: 'Suzhou Fanmao Textile — Performance Fabrics',
  ja: '蘇州凡茂紡織 | 機能性生地',
}

export default function LocaleProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [preferred, setPreferred] = useState(storedLocale)
  const requested = new URLSearchParams(search).get('lang')
  const locale = requested === 'ja' || requested === 'en' ? requested : preferred

  useLayoutEffect(() => {
    document.documentElement.lang = locale
    document.title = titles[locale]
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // Navigation still works when browser storage is unavailable.
    }
  }, [locale])

  function setLocale(next: Locale) {
    const params = new URLSearchParams(search)
    params.set('lang', next)
    setPreferred(next)
    void navigate({ pathname, search: `?${params}`, hash }, { replace: true, preventScrollReset: true })
  }

  const t: Translate = (message, values) => translate(locale, message, values)

  return <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>
}
