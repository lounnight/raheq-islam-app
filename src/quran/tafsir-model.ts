/**
 * Tafsir catalog and parsing helpers.
 *
 * Ported from the website so the mobile app exposes exactly the same books and
 * URLs (the website is the source of truth). No full collection is bundled or
 * downloaded automatically — users choose books in the downloads screen.
 */

export type QuranSource = {
  id: string
  name: string
  language: string
  type: 'tafsir' | 'translation'
  url: string
}

export type TafsirEntry = { key: string; surah: number; aya: number; text: string }

export type TafsirChunkPart = {
  file: string
  index: number
  count: number
  startSurah: number
  startAya: number
  endSurah: number
  endAya: number
  startKey: number
  endKey: number
  size: number
  compressedSize: number
  sha256: string
}

export type TafsirManifest = {
  id: string
  version: number
  format: string
  compression: string
  source: string
  count: number
  originalSize: number
  sha256: string
  parts: TafsirChunkPart[]
}

export const RAHEQ_DATA_BASE = 'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/quran'
export const TAFSIR_DIR_URL = `${RAHEQ_DATA_BASE}/tafsser`
export const TAFSIR_CHUNKS_DIR_URL = `${TAFSIR_DIR_URL}/chunks`

/**
 * jsDelivr rejects some large Tafsir files with HTTP 403. The raw GitHub host
 * serves the identical `main` branch paths, so every download has a fallback.
 */
export const RAHEQ_RAW_BASE = 'https://raw.githubusercontent.com/lounnight/raheq-data/main/database/quran'
export const TAFSIR_RAW_DIR_URL = `${RAHEQ_RAW_BASE}/tafsser`
export const TAFSIR_RAW_CHUNKS_DIR_URL = `${TAFSIR_RAW_DIR_URL}/chunks`

export const CHUNKED_TAFSIR_IDS: ReadonlySet<string> = new Set(['qortoby', 'tabary', 'tanweer'])
export const DEFAULT_TAFSIR_ID = 'ar_muyassar'

export function isChunkedTafsir(id: string): boolean {
  return CHUNKED_TAFSIR_IDS.has(id)
}

export function tafsirManifestUrl(id: string): string {
  return `${TAFSIR_CHUNKS_DIR_URL}/${id}/manifest.json`
}

export function tafsirChunkUrl(id: string, file: string): string {
  return `${TAFSIR_CHUNKS_DIR_URL}/${id}/${file}`
}

export function tafsirFileUrl(id: string): string {
  return `${TAFSIR_DIR_URL}/${id}.json`
}

export function tafsirManifestFallbackUrl(id: string): string {
  return `${TAFSIR_RAW_CHUNKS_DIR_URL}/${id}/manifest.json`
}

export function tafsirChunkFallbackUrl(id: string, file: string): string {
  return `${TAFSIR_RAW_CHUNKS_DIR_URL}/${id}/${file}`
}

export function tafsirFileFallbackUrl(id: string): string {
  return `${TAFSIR_RAW_DIR_URL}/${id}.json`
}

/** Primary CDN first, raw GitHub second. Never point a download at one URL only. */
export function tafsirDownloadUrls(id: string, file?: string): [string, string] {
  if (file) {
    return [tafsirChunkUrl(id, file), tafsirChunkFallbackUrl(id, file)]
  }
  if (isChunkedTafsir(id)) {
    return [tafsirManifestUrl(id), tafsirManifestFallbackUrl(id)]
  }
  return [tafsirFileUrl(id), tafsirFileFallbackUrl(id)]
}

export const TAFSIR_SOURCES: QuranSource[] = [
  { id: 'ar_muyassar', name: 'التفسير الميسر', language: 'ar', type: 'tafsir', url: tafsirFileUrl('ar_muyassar') },
  { id: 'sa3dy', name: 'تفسير السعدي', language: 'ar', type: 'tafsir', url: tafsirFileUrl('sa3dy') },
  { id: 'katheer', name: 'تفسير ابن كثير', language: 'ar', type: 'tafsir', url: tafsirFileUrl('katheer') },
  { id: 'baghawy', name: 'تفسير البغوي', language: 'ar', type: 'tafsir', url: tafsirFileUrl('baghawy') },
  { id: 'qortoby', name: 'تفسير القرطبي', language: 'ar', type: 'tafsir', url: tafsirManifestUrl('qortoby') },
  { id: 'tabary', name: 'تفسير الطبري', language: 'ar', type: 'tafsir', url: tafsirManifestUrl('tabary') },
  { id: 'waseet', name: 'التفسير الوسيط', language: 'ar', type: 'tafsir', url: tafsirFileUrl('waseet') },
  { id: 'tanweer', name: 'تفسير التحرير والتنوير', language: 'ar', type: 'tafsir', url: tafsirManifestUrl('tanweer') },
]

export function getTafsirSource(id: string): QuranSource | undefined {
  return TAFSIR_SOURCES.find((source) => source.id === id)
}

export function ayahKey(surah: number, aya: number): string {
  return `${surah}:${aya}`
}

export function tafsirGlobalKey(surah: number, aya: number): number {
  return surah * 1_000_000 + aya
}

export function isTafsirManifest(value: unknown): value is TafsirManifest {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.compression !== 'string') return false
  if (!Array.isArray(record.parts)) return false
  return record.parts.every((part) => {
    if (typeof part !== 'object' || part === null) return false
    const item = part as Record<string, unknown>
    return (
      typeof item.file === 'string' &&
      typeof item.startKey === 'number' &&
      typeof item.endKey === 'number'
    )
  })
}

export function findTafsirPart(
  manifest: TafsirManifest,
  surah: number,
  aya: number,
): TafsirChunkPart | undefined {
  const key = tafsirGlobalKey(surah, aya)
  const ordered = [...manifest.parts].sort((a, b) => a.startKey - b.startKey)
  for (const part of ordered) {
    if (key >= part.startKey && key <= part.endKey) return part
  }
  return ordered[ordered.length - 1]
}

/** Strip HTML the same way the website's source service does. */
export function stripTafsirHtml(value: string): string {
  return value
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

type RawTafsirEntry = {
  id?: number
  sura?: number
  sura_number?: number
  surah_number?: number
  aya?: number
  verse_number?: number
  text?: string
  tafsir?: string
  content?: string
}

function normalizeText(entry: RawTafsirEntry): string | null {
  for (const field of [entry.tafsir, entry.text, entry.content]) {
    if (typeof field === 'string' && field.trim()) return stripTafsirHtml(field)
  }
  return null
}

/** Build a `surah:aya -> entry` map from the raw raheq-data array. */
export function buildTafsirEntryMap(raw: unknown): Map<string, TafsirEntry> {
  const map = new Map<string, TafsirEntry>()
  if (!Array.isArray(raw)) return map
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as RawTafsirEntry
    const surah = entry.sura ?? entry.sura_number ?? entry.surah_number
    const aya = entry.aya ?? entry.verse_number
    const text = normalizeText(entry)
    if (!Number.isFinite(surah) || !Number.isFinite(aya) || !text) continue
    const key = ayahKey(surah as number, aya as number)
    map.set(key, { key, surah: surah as number, aya: aya as number, text })
  }
  return map
}
