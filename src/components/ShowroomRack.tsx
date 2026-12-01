import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '../i18n/locale'
import { garmentImage } from '../data/garments'
import type { GarmentView } from '../data/garments'
import { RACK_ITEMS, rackAssetUrl } from '../data/rackGarments'
import type { RackManifest, ResolvedRackItem } from '../data/rackGarments'
import { GarmentController, rackPositions, slideStep } from '../lib/rackPhysics'

const GarmentFabricDetails = lazy(() => import('./GarmentFabricDetails'))

const DETAIL_VIEWS: { id: GarmentView; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'texture', label: 'Fabric texture' },
  { id: 'alternate', label: 'Detail view' },
]

interface LoadedAtlas {
  manifest: RackManifest
  image: HTMLImageElement
}

function drawAtlasFrame(
  canvas: HTMLCanvasElement,
  atlas: LoadedAtlas,
  frameIndex: number
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height, columns, frameCount } = atlas.manifest
  const clamped = Math.max(0, Math.min(frameCount - 1, frameIndex))
  const col = clamped % columns
  const row = Math.floor(clamped / columns)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(atlas.image, col * width, row * height, width, height, 0, 0, width, height)
}

export default function ShowroomRack() {
  const { t } = useLocale()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])
  const cssTurnRefs = useRef<(HTMLDivElement | null)[]>([])
  const controllersRef = useRef<GarmentController[]>([])
  const slideStateRef = useRef<{ x: number; v: number }[]>([])
  const atlasesRef = useRef<(LoadedAtlas | null)[]>(RACK_ITEMS.map(() => null))
  const inViewRef = useRef(true)
  const reducedMotionRef = useRef(false)
  const activeRef = useRef(-1)
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)

  const [stageWidth, setStageWidth] = useState(1120)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [selectedItem, setSelectedItem] = useState<ResolvedRackItem | null>(null)
  const [detailView, setDetailView] = useState<GarmentView>('front')
  const [fabricNumber, setFabricNumber] = useState<string | null>(null)
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({})
  const openerRef = useRef<HTMLButtonElement | null>(null)

  const isCompact = stageWidth < 720
  const garmentWidth = isCompact ? 196 : Math.min(276, Math.max(200, stageWidth * 0.24))
  const garmentHeight = Math.round(garmentWidth * (448 / 384))

  // Respect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotionRef.current = mq.matches
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Measure container width responsively
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => setStageWidth(el.clientWidth || 1120)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Pause animation loop whenever scrolled out of viewport
  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      entries => {
        inViewRef.current = entries[0]?.isIntersecting ?? true
      },
      { threshold: 0.05 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Load any configured 30-frame transparent atlases
  useEffect(() => {
    let cancelled = false
    RACK_ITEMS.forEach((item, idx) => {
      if (!item.atlasDir) return
      const dir = item.atlasDir
      fetch(rackAssetUrl(dir, 'manifest.json'))
        .then(r => (r.ok ? r.json() : Promise.reject(new Error('manifest missing'))))
        .then((manifest: RackManifest) => {
          if (cancelled) return
          const img = new Image()
          img.decoding = 'async'
          img.onload = () => {
            if (cancelled) return
            const loaded: LoadedAtlas = { manifest, image: img }
            atlasesRef.current[idx] = loaded
            const canvas = canvasRefs.current[idx]
            const ctrl = controllersRef.current[idx]
            if (canvas) drawAtlasFrame(canvas, loaded, ctrl ? ctrl.frame : 0)
            setLoadedMap(prev => ({ ...prev, [item.garmentId]: true }))
          }
          img.src = rackAssetUrl(dir, manifest.atlas)
        })
        .catch(() => {
          // Graceful fallback to photo card if atlas unavailable
        })
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Helper to apply visual frame/angle for index i
  const applyVisual = useCallback((idx: number, frame: number, position: number) => {
    const atlas = atlasesRef.current[idx]
    const canvas = canvasRefs.current[idx]
    if (atlas && canvas) {
      drawAtlasFrame(canvas, atlas, frame)
      return
    }
    const cssNode = cssTurnRefs.current[idx]
    if (cssNode) {
      const yaw = (1 - position) * 64
      const scaleX = 0.44 + position * 0.56
      cssNode.style.transform = `perspective(900px) rotateY(${yaw.toFixed(2)}deg) scaleX(${scaleX.toFixed(3)})`
    }
  }, [])

  // Initialize controllers once
  useEffect(() => {
    controllersRef.current = RACK_ITEMS.map((_, idx) =>
      new GarmentController({
        frameCount: 30,
        durationMs: 360,
        returnDurationMs: 420,
        endpointWindow: 0.22,
        onFrame: (frame, pos) => applyVisual(idx, frame, pos),
      })
    )
    // Paint initial resting state
    RACK_ITEMS.forEach((_, idx) => applyVisual(idx, 0, 0))
  }, [applyVisual])

  // Animation loop (stops cleanly when all turns & slides settle or scrolled off-screen)
  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return
    lastTimeRef.current = performance.now()
    const tick = (now: number) => {
      if (!inViewRef.current) {
        rafRef.current = null
        return
      }
      const deltaMs = Math.min(50, Math.max(0, now - lastTimeRef.current))
      lastTimeRef.current = now

      let busy = false
      const ctrls = controllersRef.current
      for (let i = 0; i < ctrls.length; i++) {
        if (ctrls[i].step(deltaMs)) busy = true
      }

      if (!isCompact && stageRef.current) {
        const w = stageRef.current.clientWidth || stageWidth
        const targets = rackPositions({
          count: RACK_ITEMS.length,
          width: w,
          garmentWidth,
          active: activeRef.current,
          profileHalfRatio: 0.16,
          frontHalfRatio: 0.43,
          minimumSpread: 16,
        })
        if (slideStateRef.current.length !== RACK_ITEMS.length) {
          slideStateRef.current = targets.map(x => ({ x, v: 0 }))
        }
        for (let i = 0; i < targets.length; i++) {
          const cur = slideStateRef.current[i]
          const next = reducedMotionRef.current
            ? { position: targets[i], velocity: 0 }
            : slideStep(cur.x, cur.v, targets[i], deltaMs, 15)
          cur.x = next.position
          cur.v = next.velocity
          if (Math.abs(cur.x - targets[i]) > 0.05 || Math.abs(cur.v) > 0.25) busy = true
          const node = itemRefs.current[i]
          if (node) node.style.transform = `translate3d(${cur.x.toFixed(2)}px, 0, 0)`
        }
      }

      if (busy) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [garmentWidth, isCompact, stageWidth])

  // Re-position desktop rail items when width or active changes
  useEffect(() => {
    if (isCompact) {
      itemRefs.current.forEach(node => {
        if (node) node.style.transform = ''
      })
      return
    }
    const targets = rackPositions({
      count: RACK_ITEMS.length,
      width: stageWidth,
      garmentWidth,
      active: activeRef.current,
      profileHalfRatio: 0.16,
      frontHalfRatio: 0.43,
      minimumSpread: 16,
    })
    slideStateRef.current = targets.map(x => ({ x, v: 0 }))
    targets.forEach((x, i) => {
      const node = itemRefs.current[i]
      if (node) node.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
    })
  }, [garmentWidth, isCompact, stageWidth])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const setActive = useCallback(
    (nextIndex: number) => {
      activeRef.current = nextIndex
      setActiveIndex(nextIndex)
      const immediate = reducedMotionRef.current
      controllersRef.current.forEach((ctrl, i) => {
        ctrl.setTarget(i === nextIndex ? 1 : 0, { immediate })
      })
      startLoop()
    },
    [startLoop]
  )

  const handleSelectItem = (item: ResolvedRackItem, idx: number) => {
    if (isCompact && activeIndex !== idx) {
      setActive(idx)
      return
    }
    setSelectedItem(item)
    setDetailView('front')
  }

  const activeGarment = activeIndex >= 0 ? RACK_ITEMS[activeIndex] : null

  return (
    <div className="mt-10 border border-[#c9c3b8] bg-[#f4f1ec] shadow-[0_24px_60px_rgba(26,26,26,0.06)]">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d8d3c8] px-5 py-4 md:px-8">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#f0531a]" aria-hidden="true" />
          <p className="font-tech text-xs uppercase tracking-[0.18em] text-[#1a1a1a]">
            {t('Interactive Showroom Rack')}
          </p>
        </div>
        <p className="font-tech text-xs uppercase tracking-[0.12em] text-[#6b665e]">
          {isCompact
            ? t('Tap a garment to turn front · Tap again for specs')
            : t('Hover to turn front · Click to inspect fabric & views')}
        </p>
      </div>

      {/* Main interactive rack stage */}
      <div
        ref={stageRef}
        onMouseLeave={() => {
          if (!isCompact) setActive(-1)
        }}
        className="relative overflow-hidden bg-[radial-gradient(circle_at_50%_18%,#faf8f4_0%,#f1ede6_62%,#e6e1d7_100%)]"
      >
        {/* Brushed chrome horizontal showroom rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-9 z-10 h-[7px] bg-[linear-gradient(180deg,#fdfdfc_0%,#b7b3ab_48%,#7d7971_100%)] shadow-[0_4px_12px_rgba(26,26,26,0.18)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-6 top-0 z-0 h-10 w-[5px] bg-[linear-gradient(90deg,#9b968e,#dcd8d0,#78746c)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 top-0 z-0 h-10 w-[5px] bg-[linear-gradient(90deg,#9b968e,#dcd8d0,#78746c)]"
        />

        {/* Rack items container: absolute physics on desktop, horizontal rail on mobile */}
        <div
          className={
            isCompact
              ? 'flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-8 pt-10'
              : 'relative w-full'
          }
          style={isCompact ? undefined : { height: garmentHeight + 132 }}
        >
          {RACK_ITEMS.map((item, idx) => {
            const isActive = activeIndex === idx
            const hasAtlas = Boolean(item.atlasDir && loadedMap[item.garmentId])
            const scale = item.heightScale ?? 1
            const itemW = Math.round(garmentWidth * scale)
            const itemH = Math.round(garmentHeight * scale)

            return (
              <button
                key={item.garmentId}
                ref={el => {
                  itemRefs.current[idx] = el
                }}
                type="button"
                aria-label={`${t(item.garment.name)}${item.garment.fabricNumber ? ` #${item.garment.fabricNumber}` : ''}`}
                aria-pressed={isActive}
                onMouseEnter={() => {
                  if (!isCompact) setActive(idx)
                }}
                onFocus={() => setActive(idx)}
                onClick={() => handleSelectItem(item, idx)}
                className={
                  isCompact
                    ? 'group relative flex shrink-0 snap-center flex-col items-center focus:outline-none'
                    : 'group absolute top-10 left-0 flex flex-col items-center focus:outline-none'
                }
                style={
                  isCompact
                    ? { width: itemW }
                    : {
                        width: itemW,
                        marginLeft: -itemW / 2,
                        zIndex: isActive ? 30 : 20 - Math.abs(idx - (activeIndex >= 0 ? activeIndex : 2)),
                      }
                }
              >
                {/* Stationary steel hanging hook & vertical wire from chrome rail */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex flex-col items-center"
                >
                  <div className="-mt-[6px] h-3.5 w-3.5 rounded-full border-[2px] border-[#6b675f] bg-transparent" />
                  <div className="h-5 w-[1.5px] bg-[#78746c]" />
                </div>

                {/* Garment visual box */}
                <div
                  className="relative flex items-start justify-center"
                  style={{ width: itemW, height: itemH }}
                >
                  {item.atlasDir ? (
                    <>
                      <canvas
                        ref={el => {
                          canvasRefs.current[idx] = el
                        }}
                        className={`h-full w-full object-contain transition-opacity duration-200 ${hasAtlas ? 'opacity-100' : 'opacity-0'}`}
                        style={{ filter: 'drop-shadow(0 18px 22px rgba(26,26,26,0.14))' }}
                      />
                      {!hasAtlas && (
                        <img
                          src={rackAssetUrl(item.atlasDir, 'profile.webp')}
                          alt={t(item.garment.name)}
                          className="absolute inset-0 h-full w-full object-contain"
                        />
                      )}
                    </>
                  ) : (
                    <div
                      ref={el => {
                        cssTurnRefs.current[idx] = el
                      }}
                      className="flex h-full w-full flex-col items-center justify-start will-change-transform"
                      style={{ transformOrigin: '50% 4%' }}
                    >
                      {/* Minimal wooden hanger bar for items awaiting turn video */}
                      <div
                        aria-hidden="true"
                        className={`mb-[-6px] h-[7px] rounded-full bg-[linear-gradient(180deg,#d2ad7d_0%,#a57b4c_100%)] shadow-sm ${item.isBottom ? 'w-[54%]' : 'w-[46%]'}`}
                      />
                      <img
                        src={garmentImage(item.garmentId, 'front', 480)}
                        srcSet={`${garmentImage(item.garmentId, 'front', 480)} 480w, ${garmentImage(item.garmentId, 'front', 960)} 960w`}
                        sizes="280px"
                        loading="lazy"
                        decoding="async"
                        alt={t(item.garment.name)}
                        className="h-[92%] w-full object-contain"
                        style={{
                          mixBlendMode: 'multiply',
                          filter: 'brightness(1.03) contrast(1.05) drop-shadow(0 14px 18px rgba(26,26,26,0.12))',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Compact bottom pill for mobile & focus state */}
                <div
                  className={`mt-2 flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-tech text-[11px] uppercase tracking-wider transition-all duration-200 ${
                    isActive
                      ? 'bg-[#1a1a1a] text-[#f4f1ec] opacity-100'
                      : 'bg-[#e6e1d7]/85 text-[#59554e] opacity-80 group-hover:opacity-100'
                  }`}
                >
                  <span className="truncate max-w-[140px]">{t(item.garment.shortName)}</span>
                  {item.garment.fabricNumber && (
                    <span className={isActive ? 'text-[#f0531a]' : 'text-[#a63810]'}>
                      #{item.garment.fabricNumber}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        {/* Showroom floor subtle shadow line & live active readout bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#d8d3c8] bg-[#faf8f4]/90 px-5 py-3.5 md:px-8">
          <div className="min-w-0">
            {activeGarment ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-sm font-semibold text-[#1a1a1a] md:text-base">
                  {t(activeGarment.garment.name)}
                </span>
                <span className="text-xs text-[#6b665e] md:text-sm">
                  {t(activeGarment.garment.material)}
                </span>
              </div>
            ) : (
              <p className="text-sm text-[#6b665e]">
                {t('Six signature exhibition sample garments — hover or tap any piece to inspect.')}
              </p>
            )}
          </div>
          {activeGarment && (
            <button
              type="button"
              onClick={() => {
                setSelectedItem(activeGarment)
                setDetailView('front')
              }}
              className="inline-flex min-h-10 items-center gap-2 bg-[#1a1a1a] px-4 py-2 font-tech text-xs uppercase tracking-wider text-[#f4f1ec] transition-colors hover:bg-[#f0531a]"
            >
              <span>{t('Inspect details')}</span>
              <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline expandable showroom inspector panel when a garment is clicked */}
      {selectedItem && (
        <div
          role="region"
          aria-label={t(selectedItem.garment.name)}
          className="border-t-2 border-[#1a1a1a] bg-[#faf9f7] p-5 md:p-8"
        >
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <div className="relative aspect-[5/4] overflow-hidden border border-[#dcd7cc] bg-[#f4f1ec]">
                <img
                  key={`${selectedItem.garmentId}-${detailView}`}
                  src={garmentImage(selectedItem.garmentId, detailView, 960)}
                  srcSet={`${garmentImage(selectedItem.garmentId, detailView, 480)} 480w, ${garmentImage(selectedItem.garmentId, detailView, 960)} 960w`}
                  sizes="(min-width: 1024px) 560px, 92vw"
                  alt={t(selectedItem.garment.name)}
                  className="absolute inset-0 h-full w-full object-contain p-4"
                />
              </div>
              <div className="mt-2 flex border-b border-[#c9c3b8]">
                {DETAIL_VIEWS.filter(v => selectedItem.garment.views.includes(v.id)).map(v => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={detailView === v.id}
                    onClick={() => setDetailView(v.id)}
                    className={`min-h-11 flex-1 border-b-2 px-2 py-2.5 font-tech text-xs uppercase tracking-wider transition-colors ${
                      detailView === v.id
                        ? 'border-[#f0531a] text-[#a63810]'
                        : 'border-transparent text-[#59554e] hover:text-[#a63810]'
                    }`}
                  >
                    {t(v.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-tech text-xs uppercase tracking-[0.18em] text-[#a63810]">
                    {t('Garment application')}
                    {selectedItem.garment.fabricNumber ? ` · #${selectedItem.garment.fabricNumber}` : ''}
                  </p>
                  <h3 className="mt-2 font-display text-3xl text-[#1a1a1a] md:text-4xl">
                    {t(selectedItem.garment.name)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="min-h-10 border border-[#c9c3b8] px-3 py-1.5 font-tech text-xs uppercase tracking-wider text-[#59554e] transition-colors hover:border-[#1a1a1a] hover:text-[#1a1a1a]"
                >
                  {t('Close')}
                </button>
              </div>

              <p className="mt-4 text-base leading-relaxed text-[#59554e]">
                {t(selectedItem.garment.material)}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                {selectedItem.garment.fabricNumber && (
                  <button
                    ref={openerRef}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setFabricNumber(selectedItem.garment.fabricNumber!)}
                    className="inline-flex min-h-11 items-center gap-3 bg-[#1a1a1a] px-5 py-2.5 font-tech text-xs uppercase tracking-wider text-[#f4f1ec] transition-colors hover:bg-[#f0531a]"
                  >
                    <span>{t('View fabric {reference}', { reference: selectedItem.garment.fabricNumber })}</span>
                    <span aria-hidden="true">↗</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {fabricNumber && selectedItem && (
        <Suspense
          fallback={
            <p role="status" className="px-6 py-3 text-sm text-[#59554e]">
              {t('Loading fabric details…')}
            </p>
          }
        >
          <GarmentFabricDetails
            number={fabricNumber}
            garmentId={selectedItem.garmentId}
            onClose={() => setFabricNumber(null)}
            opener={openerRef}
          />
        </Suspense>
      )}
    </div>
  )
}
