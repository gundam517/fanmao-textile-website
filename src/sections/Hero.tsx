import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../i18n/locale'
import { ArrowDown, ArrowUpRight } from 'lucide-react'

const HERO_VIDEO = `${import.meta.env.BASE_URL}hero/fanmao-hero-loop.mp4`
const HERO_POSTER = `${import.meta.env.BASE_URL}hero/fanmao-hero-poster.jpg`

export default function Hero() {
  const { t } = useLocale()
  const sectionRef = useRef<HTMLElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)

  useEffect(() => {
    const video = videoRef.current
    const section = sectionRef.current
    if (!video || !section) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) {
      pausedRef.current = true
      setPaused(true)
      video.pause()
    }

    let inView = true
    const syncPlayback = () => {
      if (pausedRef.current || !inView || document.hidden) {
        video.pause()
      } else {
        void video.play().catch(() => {})
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? true
        syncPlayback()
      },
      { threshold: 0.05 }
    )
    observer.observe(section)

    const onVisibility = () => syncPlayback()
    const onReducedChange = () => {
      if (reduced.matches) {
        pausedRef.current = true
        setPaused(true)
      }
      syncPlayback()
    }

    document.addEventListener('visibilitychange', onVisibility)
    reduced.addEventListener('change', onReducedChange)
    syncPlayback()

    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      reduced.removeEventListener('change', onReducedChange)
    }
  }, [])

  const toggleMotion = () => {
    const next = !paused
    pausedRef.current = next
    setPaused(next)
    const video = videoRef.current
    if (!video) return
    if (next) video.pause()
    else void video.play().catch(() => {})
  }

  return (
    <section ref={sectionRef} id="top" className="hero-scene relative isolate overflow-hidden bg-[#f4f1ec]">
      <div className="hero-scene-layout relative flex flex-col">
        {/* Seamless 3-clip stitched hero background video */}
        <video
          ref={videoRef}
          src={HERO_VIDEO}
          poster={HERO_POSTER}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right lg:object-center"
        />

        {/* Warm-greige left-side veil keeps typography razor-sharp while showcasing video on the right */}
        <div className="hero-scene-veil pointer-events-none absolute inset-0 z-[1]" aria-hidden="true" />

        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 pt-28 md:px-10 2xl:pt-36">
          <div className="flex flex-wrap justify-between gap-3 border-b border-[#b8b2a7]/50 pb-4 font-tech text-xs uppercase tracking-wider text-[#59554e]">
            <span>{t("Fanmao Textile / Material perspectives")}</span>
            <span>{t("Shengze, Suzhou · Est. 2005")}</span>
          </div>

          <div className="flex flex-1 items-center pb-24 pt-12 md:pb-20 lg:pb-10 lg:pt-10">
            <div className="min-w-0 lg:w-[52%]">
              <p className="mb-5 font-tech text-sm uppercase tracking-wider text-[#a63810]">
                {t("Fabric supplier to global outdoor brands")}
              </p>
              <h1 className="font-display text-[clamp(2.4rem,8.5vw,5.5rem)] leading-[1.02] tracking-tight">
                {t("PERFORMANCE")}
                <br />
                <span className="text-[#f0531a]">{t("FABRICS.")}</span>
              </h1>
              <p className="mt-7 max-w-md text-base leading-relaxed text-[#59554e] md:text-lg">
                {t("Materials for the outdoors, movement, warmth and everyday comfort.")}
              </p>
              <div className="pointer-events-auto mt-8 flex w-fit flex-wrap gap-3">
                <a
                  href="#categories"
                  className="inline-flex items-center gap-5 bg-[#1a1a1a] px-5 py-4 font-tech text-sm uppercase tracking-wide text-white transition-colors hover:bg-[#f0531a]"
                >
                  {t("Browse fabrics")}
                  <ArrowDown size={16} />
                </a>
                <a
                  href="#about"
                  className="inline-flex items-center gap-5 border border-[#b8b2a7] bg-[#f4f1ec]/75 px-5 py-4 font-tech text-sm uppercase tracking-wide backdrop-blur-sm transition-colors hover:bg-[#ece8e0]"
                >
                  {t("Our story")}
                  <ArrowUpRight size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-right accessible motion control */}
        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-7xl items-end justify-end px-5 pb-6 md:px-10">
          <button
            type="button"
            onClick={toggleMotion}
            aria-pressed={paused}
            className="pointer-events-auto min-h-11 bg-[#f4f1ec]/85 px-3.5 py-2 font-tech text-xs uppercase tracking-wider text-[#59554e] underline decoration-[#b8b2a7] underline-offset-4 backdrop-blur-sm transition-colors hover:text-[#1a1a1a]"
          >
            {t(paused ? 'Play motion' : 'Pause motion')}
          </button>
        </div>
      </div>
    </section>
  )
}
