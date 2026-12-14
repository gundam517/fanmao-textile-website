import { LOCALES, useLocale } from '../i18n/locale'
import type { Locale } from '../i18n/locale'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Search, X } from 'lucide-react'
import FabricProductDialog from '../components/FabricProductDialog'
import { productNumber } from '../data/catalogProducts'
import { compositionText, displayReference, fabricName, imageUrl, previewSrcSet, weightText, widthText } from '../data/productPresentation'
import type { FabricProduct } from '../data/products'
import type { FabricCategory } from '../data/fabricCategories'

const PAGE_SIZE = 8
const SEARCH_LOCALES = Object.keys(LOCALES) as Locale[]

function normalizedSearch(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s/g, '')
}

export default function ProductCatalog({ category, products, children }: { category?: FabricCategory; products: FabricProduct[]; children?: ReactNode }) {
  const { locale, t } = useLocale()
  const photoProducts = products.filter(product => product.images.swatch)
  const garmentProducts = products.filter(product => product.images.garment)
  const [scope, setScope] = useState<'photos' | 'garments' | 'all'>(category && photoProducts.length ? 'photos' : category && garmentProducts.length ? 'garments' : 'all')
  const [initialView, setInitialView] = useState<'fabric' | 'garment'>('fabric')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<FabricProduct | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const resultsStart = useRef<HTMLParagraphElement>(null)
  const source = scope === 'photos' ? photoProducts : scope === 'garments' ? garmentProducts : products
  const term = normalizedSearch(query)
  const shortVariant = term.match(/^(\d{3})([a-z]*)[/-](\d+)$/)
  const showResults = !!category || !!term
  const categoryName = category ? t(category.name) : ''
  const results = showResults ? source.filter(product => {
    if (!term) return true
    if (/^\d{3}$/.test(term)) return productNumber(product) === term
    if (shortVariant) {
      const reference = normalizedSearch(displayReference(product)).match(/(\d{3})([a-z]*)\/(\d+)$/)
      return reference && reference[1] === shortVariant[1] && reference[3] === shortVariant[3]
        && (!shortVariant[2] || reference[2] === shortVariant[2])
    }
    return [
      product.code, product.composition, product.english?.stretchType, product.english?.finish,
      ...SEARCH_LOCALES.flatMap(language => [fabricName(product, language), compositionText(product, language)]),
    ]
      .some(value => value && normalizedSearch(value).includes(term))
  }) : []
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const visible = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function changePage(next: number) {
    setPage(next)
    resultsStart.current?.scrollIntoView({ behavior: 'instant', block: 'start' })
    resultsStart.current?.focus({ preventScroll: true })
  }

  function openProduct(product: FabricProduct, button: HTMLButtonElement) {
    opener.current = button
    setInitialView(scope === 'garments' ? 'garment' : 'fabric')
    setSelected(product)
  }

  function clearSearch() {
    setQuery('')
    setPage(1)
    searchInput.current?.focus()
  }

  return (
    <>
    <div id={category ? 'category-browser' : undefined} aria-label={category ? t("{category} products", { category: categoryName }) : undefined} className="mt-8 bg-[#ece8e0] p-4 text-[#1a1a1a] md:p-7">
        <div className={category ? "flex flex-col gap-5 border-b border-[#c9c2b6] pb-4 md:flex-row md:items-center md:justify-between" : ""}>
          {category && <div className="flex flex-wrap gap-2" role="group" aria-label={t("Category view")}>
            {([
              ...(photoProducts.length ? [['photos', t("Photos ({count})", { count: photoProducts.length })] as const] : []),
              ...(garmentProducts.length ? [['garments', t("Garments ({count})", { count: garmentProducts.length })] as const] : []),
              ['all', t("References ({count})", { count: products.length })],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={scope === value}
                aria-controls="catalog-results"
                onClick={() => { setScope(value); setPage(1) }}
                className={`min-h-11 px-2 py-3 font-tech text-sm transition-colors sm:px-4 ${scope === value ? 'bg-[#1a1a1a] text-white' : 'text-[#59554e] hover:bg-[#ded8cd]'}`}
              >{label}</button>
            ))}
          </div>}
          <div role="search" className={category ? "md:w-80 md:min-w-0" : "max-w-2xl"}>
            <label className={category ? "sr-only" : "mb-2 block text-lg font-semibold"} htmlFor="catalog-search">
              {t(category ? "Search fabrics" : "Search all fabrics")}
            </label>
            <div className="flex min-h-11 items-center gap-3 border-b border-[#9a9286] focus-within:border-[#a63810]">
            <Search size={17} className="shrink-0 text-[#6b665e]" aria-hidden="true" />
            <input
              ref={searchInput}
              id="catalog-search"
              type="search"
              autoComplete="off"
              value={query}
              onChange={event => { setQuery(event.target.value); setPage(1) }}
              placeholder={t(category ? "Search within this category" : "Enter a fabric reference or keyword")}
              className={`min-h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[#6b665e] ${category ? '' : '[&::-webkit-search-cancel-button]:appearance-none'}`}
            />
            {!category && query && (
              <button type="button" onClick={clearSearch} aria-label={t("Clear search")} className="flex h-11 w-11 shrink-0 items-center justify-center text-[#59554e] transition-colors hover:text-[#a63810]">
                <X size={18} aria-hidden="true" />
              </button>
            )}
            </div>
          </div>
        </div>

        <p ref={resultsStart} tabIndex={-1} role="status" className={showResults ? "scroll-mt-[100px] py-4 font-tech text-sm text-[#59554e] outline-none md:py-5" : "sr-only"}>
          {showResults && t(`{count} ${results.length === 1 ? 'reference' : 'references'} ${term ? 'matching “{query}”' : 'in {category}'}`, { count: results.length, query: query.trim(), category: categoryName })}
        </p>

        {showResults && (
        <div id="catalog-results">
          {results.length === 0 ? (
            <div className="border-t border-[#c9c2b6] py-14 text-center">
              <p className="text-lg font-semibold">{t("No fabrics found.")}</p>
              <p className="mt-2 text-sm text-[#59554e]">{t(category ? "Try another reference in this category." : "Try another fabric reference or keyword.")}</p>
              {category && <button type="button" onClick={clearSearch} className="mt-5 min-h-11 border-b border-[#a63810] px-3 text-sm text-[#a63810]">{t("Clear search")}</button>}
              {scope !== 'all' && <button type="button" onClick={() => { setScope('all'); setPage(1) }} className="ml-4 mt-5 min-h-11 border-b border-[#a63810] px-3 text-sm text-[#a63810]">{t("Search all references in this category")}</button>}
            </div>
          ) : scope !== 'all' ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3 xl:grid-cols-4">
              {visible.map(product => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={event => openProduct(product, event.currentTarget)}
                    aria-label={t("View fabric {reference}", { reference: displayReference(product) })}
                    aria-describedby={fabricName(product, locale) ? `fabric-name-${product.id}` : undefined}
                    aria-haspopup="dialog"
                    className="group flex h-full w-full min-w-0 flex-col items-start text-left"
                  >
                    <span className="relative block aspect-[4/3] w-full overflow-hidden bg-[#ded8cd]">
                      <img
                        src={imageUrl((scope === 'garments' ? product.images.garment : product.images.swatch)!)}
                        srcSet={previewSrcSet((scope === 'garments' ? product.images.garment : product.images.swatch)!)}
                        sizes="(min-width: 1280px) 282px, (min-width: 1024px) 31vw, 47vw"
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none ${scope === 'garments' ? 'object-contain p-2' : 'object-cover'}`}
                      />
                      {scope === 'garments' && <span className="absolute left-2 top-2 bg-[#f4f1ec]/95 px-2 py-1 font-tech max-w-[calc(100%-1rem)] text-xs uppercase tracking-wide text-[#59554e]">{t("Garment application")}</span>}
                      <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center bg-[#f4f1ec] text-[#1a1a1a] transition-colors group-hover:bg-[#f0531a] group-hover:text-white"><ArrowUpRight size={18} aria-hidden="true" /></span>
                    </span>
                    <span className="mt-4 block max-w-full [overflow-wrap:anywhere] font-tech text-sm font-bold group-hover:text-[#a63810] sm:text-base">{displayReference(product)}</span>
                    {fabricName(product, locale) && <span id={`fabric-name-${product.id}`} title={fabricName(product, locale)} className="mt-2 line-clamp-3 max-w-full [overflow-wrap:anywhere] text-sm font-medium leading-snug sm:text-base">{fabricName(product, locale)}</span>}
                    <span className="mt-2 block max-w-full break-words text-sm leading-snug text-[#59554e]">{compositionText(product, locale)}</span>
                    {weightText(product) && <span className="mt-2 block font-tech text-[13px] text-[#59554e]">{weightText(product)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div>
              <div aria-hidden="true" className="hidden grid-cols-[180px_minmax(0,1fr)_90px_100px_24px] gap-5 border-b border-[#c9c2b6] pb-3 font-tech text-[13px] uppercase tracking-wider text-[#6b665e] lg:grid">
                <span>{t("Reference")}</span><span>{t("Fabric / Composition")}</span><span>{t("Width")}</span><span>{t("Weight")}</span><span />
              </div>
              <ul>
                {visible.map(product => (
                  <li key={product.id} className="border-b border-[#c9c2b6]">
                    <button type="button" aria-label={t("View fabric {reference}", { reference: displayReference(product) })} aria-haspopup="dialog" onClick={event => openProduct(product, event.currentTarget)} className="group grid w-full grid-cols-[1fr_24px] items-center gap-x-5 gap-y-2 py-5 text-left transition-colors hover:bg-[#e4ded4] lg:grid-cols-[180px_minmax(0,1fr)_90px_100px_24px]">
                      <span className="min-w-0 break-words font-tech text-sm font-bold group-hover:text-[#a63810]">{displayReference(product)}</span>
                      <span className="col-start-1 min-w-0 text-base leading-relaxed text-[#59554e] lg:col-auto">{fabricName(product, locale) && <span className="mb-1 block break-words font-medium text-[#1a1a1a]">{fabricName(product, locale)}</span>}{compositionText(product, locale)}</span>
                      <span className="col-start-1 text-sm text-[#59554e] lg:hidden">{[widthText(product, locale), weightText(product)].filter(Boolean).join(' / ') || '—'}</span>
                      <span className="hidden text-sm text-[#59554e] lg:block">{widthText(product, locale) || '—'}</span>
                      <span className="hidden text-sm text-[#59554e] lg:block">{weightText(product) || '—'}</span>
                      <ArrowUpRight size={19} aria-hidden="true" className="col-start-2 row-start-1 text-[#a63810] lg:col-auto lg:row-auto" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        )}

        {(category ? results.length > 0 : totalPages > 1) && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 border-t border-[#c9c2b6] pt-5 md:gap-5">
            <button type="button" disabled={page === 1} onClick={() => changePage(page - 1)} className="inline-flex min-h-11 items-center gap-2 border border-[#9a9286] px-3 py-3 font-tech text-sm transition-colors hover:bg-[#1a1a1a] hover:text-white disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#1a1a1a]"><ArrowLeft size={15} aria-hidden="true" /> {t("Previous")}</button>
            <p className="font-tech text-[13px] text-[#59554e]">{t("Page {page} of {total}", { page, total: totalPages })}</p>
            <button type="button" disabled={page === totalPages} onClick={() => changePage(page + 1)} className="inline-flex min-h-11 items-center gap-2 border border-[#9a9286] px-3 py-3 font-tech text-sm transition-colors hover:bg-[#1a1a1a] hover:text-white disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#1a1a1a]">{t("Next")} <ArrowRight size={15} aria-hidden="true" /></button>
          </div>
        )}

      <FabricProductDialog product={selected} onClose={() => setSelected(null)} opener={opener} initialView={initialView} />
    </div>
    {!showResults && children}
    </>
  )
}
