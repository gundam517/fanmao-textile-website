import type { FabricProduct } from './products'
import { translate } from '../i18n/locale'
import type { Locale } from '../i18n/locale'
import { JAPANESE_FABRIC_NAMES } from './japaneseFabricNames'

export function imageUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path}`
}

export function previewSrcSet(path: string) {
  const small = path.replace(/-960\.jpg$/, '-480.jpg')
  if (small === path) return undefined
  return `${imageUrl(small)} 480w, ${imageUrl(path)} 960w`
}

export function displayReference(product: FabricProduct) {
  return product.code.split('#')[0].replace(/\s+/g, '')
}

export function fabricName(product: FabricProduct, locale: Locale = 'en') {
  const name = product.english?.name || product.displayName
  if (locale === 'zh') {
    return product.specification?.trim().replace(/\s+/g, ' ') || (name && translate(locale, name))
  }
  return locale === 'ja' && name ? JAPANESE_FABRIC_NAMES[name] || name : name
}

export function compositionText(product: FabricProduct, locale: Locale = 'en') {
  const value = product.english?.composition || product.composition
  if (!value) return translate(locale, 'Not specified')
  const materials: Record<string, string> = { P: 'Polyester', N: 'Nylon', SP: 'Spandex', C: 'Cotton', L: 'Linen', LYOCELL: 'Lyocell' }
  const pattern = /(\d+(?:\.\d+)?)%\s*(Lyocell|SP|P|N|C|L)/gi
  const parts = [...value.matchAll(pattern)]
  if (!parts.length || value.replace(pattern, '').trim()) return value
  const composition = parts.map(([, amount, fiber]) => {
    const material = translate(locale, materials[fiber.toUpperCase()])
    return locale === 'en' ? `${amount}% ${material}` : `${material} ${amount}%`
  }).join(' / ')
  return `${composition}${/大概/.test(product.composition || '') ? translate(locale, ' (approx.)') : ''}`
}

export function widthText(product: FabricProduct, locale: Locale = 'en') {
  return product.width.value && product.width.unit
    ? `${product.width.value} ${translate(locale, product.width.unit)}`
    : null
}

export function weightText(product: FabricProduct) {
  return product.weight.value !== null && product.weight.unit ? `${product.weight.value} ${product.weight.unit}` : null
}
