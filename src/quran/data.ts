/**
 * Quran data utilities for the mobile app.
 * Data is loaded on-demand from the GitHub CDN (same source the website uses).
 */

import type {
  HizbMeta,
  NormalizedPageLayout,
  SurahMeta,
  JuzMeta,
  QuarterMeta,
  QuranVerseText,
} from './types'

export const BASE_CDN = 'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/quran'
export const LAYOUT_CDN = `${BASE_CDN}/text/layout/normalized`
// The website deploy serves its public font directory at this stable origin.
// The GitHub/jsDelivr source no longer includes these assets (HTTP 404).
export const FONTS_CDN = 'https://raheq.vercel.app/fonts'

export const TOTAL_PAGES = 604

/** QCF2 font face name for a given page (e.g. page 1 → "QCF2001"). */
export function pageFontName(page: number): string {
  return `QCF2${String(page).padStart(3, '0')}`
}

/** CDN URL for the QCF2 TTF font for a given page. */
export function pageFontUrl(page: number): string {
  return `${FONTS_CDN}/p${page}.ttf`
}

/** CDN URL for the normalized page layout JSON. */
export function pageLayoutUrl(page: number): string {
  return `${LAYOUT_CDN}/page-${String(page).padStart(3, '0')}.json`
}

export function isValidPage(page: number): boolean {
  return page >= 1 && page <= TOTAL_PAGES
}

/** Convert a number to Eastern Arabic numerals. */
export function toArabicIndic(n: number): string {
  return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
}

/** Normalize Arabic text for diacritic-insensitive search. */
export function normalizeArabic(s: string): string {
  return s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '') // diacritics + tatweel
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئىي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Resolve a verse to its exact Mushaf page using the canonical page ranges. */
export function pageForVerse(
  surah: number,
  verse: number,
  pageData: { surah: number; start: number; end: number }[],
): number {
  const index = pageData.findIndex((entry) => entry.surah === surah && entry.start <= verse && entry.end >= verse)
  return index >= 0 ? index + 1 : 1
}

// ------------------------------------------------------------------ cache

const pageLayoutCache = new Map<number, NormalizedPageLayout>()
const inflightLayouts = new Map<number, Promise<NormalizedPageLayout | null>>()

/** Synchronous cache read so mounted pages never show a fake loading state. */
export function getCachedPageLayout(page: number): NormalizedPageLayout | null {
  return pageLayoutCache.get(page) ?? null
}

export async function fetchPageLayout(page: number): Promise<NormalizedPageLayout | null> {
  if (!isValidPage(page)) return null
  const cached = pageLayoutCache.get(page)
  if (cached) return cached

  const inflight = inflightLayouts.get(page)
  if (inflight) return inflight

  const promise = (async () => {
    try {
      const res = await fetch(pageLayoutUrl(page))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: NormalizedPageLayout = await res.json()
      pageLayoutCache.set(page, data)
      return data
    } catch {
      return null
    } finally {
      inflightLayouts.delete(page)
    }
  })()

  inflightLayouts.set(page, promise)
  return promise
}

// ------------------------------------------------------------------ metadata

let _surahs: SurahMeta[] | null = null
let _juz: JuzMeta[] | null = null
let _quarters: QuarterMeta[] | null = null
let _pageData: { surah: number; start: number; end: number }[] | null = null
let _quranText: QuranVerseText[] | null = null
const metadataInflight = new Map<string, Promise<unknown>>()

/** Coalesce concurrent metadata requests from the reader, hub and audio engine. */
function loadMetadata<T>(
  key: string,
  url: string,
  get: () => T | null,
  set: (value: T) => void,
): Promise<T> {
  const cached = get()
  if (cached) return Promise.resolve(cached)
  const inflight = metadataInflight.get(key)
  if (inflight) return inflight as Promise<T>
  const promise = (async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json() as T
    set(data)
    return data
  })().finally(() => { metadataInflight.delete(key) })
  metadataInflight.set(key, promise)
  return promise
}

export function fetchSurahs(): Promise<SurahMeta[]> {
  return loadMetadata('surahs', `${BASE_CDN}/metadata/surahs.json`,
    () => _surahs, (value) => { _surahs = value })
}

export function fetchJuz(): Promise<JuzMeta[]> {
  return loadMetadata('juz', `${BASE_CDN}/metadata/juz.json`,
    () => _juz, (value) => { _juz = value })
}

export function fetchQuarters(): Promise<QuarterMeta[]> {
  return loadMetadata('quarters', `${BASE_CDN}/metadata/quarters.json`,
    () => _quarters, (value) => { _quarters = value })
}

export function fetchPageData(): Promise<{ surah: number; start: number; end: number }[]> {
  return loadMetadata('pages', `${BASE_CDN}/metadata/page_data.json`,
    () => _pageData, (value) => { _pageData = value })
}

export function fetchQuranText(): Promise<QuranVerseText[]> {
  return loadMetadata('quran-text', `${BASE_CDN}/text/quran.json`,
    () => _quranText, (value) => { _quranText = value })
}

/* ------------------------------------------------------------------ verse lookup */

let _verseIndex: Map<string, QuranVerseText> | null = null

function verseIndex(all: QuranVerseText[]): Map<string, QuranVerseText> {
  if (!_verseIndex) {
    _verseIndex = new Map(all.map((verse) => [
      `${verse.surah_number}:${verse.verse_number}`,
      verse,
    ]))
  }
  return _verseIndex
}

/** Load one ayah for the reader's action sheet without blocking page rendering. */
export async function getVerseText(surah: number, verse: number): Promise<QuranVerseText | null> {
  const all = await fetchQuranText()
  return verseIndex(all).get(`${surah}:${verse}`) ?? null
}

/** Resolve every ayah in a normalized multi-selection range. */
export async function getVersesInRange(range: {
  startSurah: number
  startVerse: number
  endSurah: number
  endVerse: number
}): Promise<QuranVerseText[]> {
  const all = await fetchQuranText()
  return all.filter((verse) => {
    const after = verse.surah_number > range.startSurah
      || (verse.surah_number === range.startSurah && verse.verse_number >= range.startVerse)
    const before = verse.surah_number < range.endSurah
      || (verse.surah_number === range.endSurah && verse.verse_number <= range.endVerse)
    return after && before
  })
}

export type NormalizedVerseIndex = {
  verses: QuranVerseText[]
  normalized: string[]
}

/** Normalize once when data loads instead of on every keystroke. */
export function buildNormalizedVerseIndex(verses: QuranVerseText[]): NormalizedVerseIndex {
  return {
    verses,
    normalized: verses.map((verse) => normalizeArabic(verse.content)),
  }
}

export function searchVerses(index: NormalizedVerseIndex, query: string, limit = 100): QuranVerseText[] {
  const normalizedQuery = normalizeArabic(query)
  if (!normalizedQuery) return []
  const results: QuranVerseText[] = []
  for (let i = 0; i < index.normalized.length && results.length < limit; i += 1) {
    if (index.normalized[i]!.includes(normalizedQuery)) results.push(index.verses[i]!)
  }
  return results
}

/** Build a map from surah number → page number (first page of that surah). */
export function buildSurahPageMap(
  pageData: { surah: number; start: number; end: number }[]
): Map<number, number> {
  const map = new Map<number, number>()
  pageData.forEach((entry, idx) => {
    // pageData index = page-1
    if (!map.has(entry.surah)) {
      map.set(entry.surah, idx + 1)
    }
  })
  return map
}

/** Build a map from juz id → page number. */
export function buildJuzPageMap(
  juz: JuzMeta[],
  pageData: { surah: number; start: number; end: number }[]
): Map<number, number> {
  const map = new Map<number, number>()
  for (const j of juz) {
    // Find first surah:verse of this juz
    const entries = Object.entries(j.verses)
    if (!entries.length) continue
    // entries[0] = [surahStr, [startVerse, endVerse]]
    const [surahStr, [startVerse]] = entries[0]
    const surahNum = Number(surahStr)
    // Find the page containing surah surahNum verse startVerse
    // Traverse pageData in order
    for (let i = 0; i < pageData.length; i++) {
      const pd = pageData[i]
      if (pd.surah === surahNum && pd.start <= startVerse && pd.end >= startVerse) {
        map.set(j.id, i + 1)
        break
      }
    }
  }
  return map
}

/** Build a quarter navigation list (every 4th quarter = hizb boundary). */
export function buildHizbList(quarters: QuarterMeta[]): HizbMeta[] {
  return quarters.map((q, i) => ({
    hizb: Math.floor(i / 4) + 1,
    quarter: (i % 4) + 1,
    surah: q.surah,
    ayah: q.ayah,
  }))
}
