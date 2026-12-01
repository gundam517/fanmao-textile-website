import { GARMENT_APPLICATIONS } from './garments'
import type { GarmentApplication } from './garments'

export interface RackManifest {
  version: number
  atlas: string
  profile: string
  front: string
  width: number
  height: number
  columns: number
  frameCount: number
  pivot: [number, number]
}

export interface RackGarmentConfig {
  garmentId: string
  /** Subfolder under public/rack/ when 30-frame transparent atlas is ready */
  atlasDir?: string
  /** True for trousers/shorts hanging from wooden clip bar */
  isBottom?: boolean
  /** Visual scale tweak so jackets & trousers balance harmoniously on one rail */
  heightScale?: number
}

export const RACK_GARMENT_CONFIGS: RackGarmentConfig[] = [
  { garmentId: 'olive-fleece-shell', atlasDir: 'olive-fleece-shell', heightScale: 0.96 },
  { garmentId: 'cationic-shell', atlasDir: 'cationic-shell', heightScale: 0.96 },
  { garmentId: 'lightweight-jacket-526', atlasDir: 'lightweight-jacket-526', heightScale: 0.92 },
  { garmentId: 'linen-cotton-white-shorts', atlasDir: 'linen-cotton-white-shorts', isBottom: true, heightScale: 0.84 },
  { garmentId: 'linen-cotton-brown-cargo', atlasDir: 'linen-cotton-brown-cargo', isBottom: true, heightScale: 0.98 },
  { garmentId: 'nylon-down-coat', atlasDir: 'nylon-down-coat', heightScale: 1.04 },
]

export interface ResolvedRackItem extends RackGarmentConfig {
  garment: GarmentApplication
}

export const RACK_ITEMS: ResolvedRackItem[] = RACK_GARMENT_CONFIGS.flatMap(cfg => {
  const garment = GARMENT_APPLICATIONS.find(g => g.id === cfg.garmentId)
  return garment ? [{ ...cfg, garment }] : []
})

export function rackAssetUrl(atlasDir: string, file: string) {
  return `${import.meta.env.BASE_URL}rack/${atlasDir}/${file}`
}
