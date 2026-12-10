/**
 * One search index for every Quran view: surahs, juz, hizb quarters and verses.
 * Pure functions only — the screen builds its lists from these results.
 */

import {
  buildNormalizedVerseIndex,
  normalizeArabic,
  pageForVerse,
  searchVerses,
  type NormalizedVerseIndex,
} from './data.ts'
import type {
  HizbMeta,
  JuzMeta,
  NotesMap,
  PageDataMeta,
  QuranVerseText,
  SurahMeta,
} from './types'

export type QuranSearchParams = {
  query: string
  surahs: SurahMeta[]
  juz: JuzMeta[]
  hizbs: HizbMeta[]
  pageData: PageDataMeta[]
  surahPageMap: Map<number, number>
  juzPageMap: Map<number, number>
  index: NormalizedVerseIndex | null
  notes?: NotesMap
  limits?: Partial<Record<'surah' | 'juz' | 'hizb' | 'verse', number>>
}

export type SurahSearchResult = { surah: SurahMeta; page: number }
export type JuzSearchResult = { juz: JuzMeta; page: number; surahName: string; startVerse: number }
export type HizbSearchResult = { hizb: HizbMeta; page: number; surahName: string }
export type VerseSearchResult = { verse: QuranVerseText; page: number; surahName: string }

export type QuranSearchResults = {
  surahs: SurahSearchResult[]
  juz: JuzSearchResult[]
  hizbs: HizbSearchResult[]
  verses: VerseSearchResult[]
}

const DEFAULT_LIMITS = { surah: 20, juz: 20, hizb: 20, verse: 60 }

/** Normalize Arabic text and accept both Western and Arabic-Indic digits. */
export function normalizeSearchText(value: string): string {
  return normalizeArabic(value)
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .toLowerCase()
    .trim()
}

/** "سورة البقرة" and "البقرة" should behave the same in the surah results. */
function stripLabels(query: string): string {
  return query.replace(/^(سوره|الجزء|جزء|الحزب|حزب|الربع|ربع)\s+/, '').trim()
}

/** An explicit label ("الحزب 2") should narrow the match to that field only. */
function labelledQuery(query: string, label: string): string | null {
  const prefix = `${normalizeSearchText(label)} `
  return query.startsWith(prefix) ? query.slice(prefix.length).trim() : null
}

function matchesAny(haystack: string[], query: string): boolean {
  return haystack.some((value) => value.includes(query))
}

function emptyResults(): QuranSearchResults {
  return { surahs: [], juz: [], hizbs: [], verses: [] }
}

export function searchQuran(params: QuranSearchParams): QuranSearchResults {
  const { query, surahs, juz, hizbs, pageData, surahPageMap, juzPageMap, index, notes } = params
  const limits = { ...DEFAULT_LIMITS, ...params.limits }
  const fullQuery = normalizeSearchText(query)
  if (!fullQuery) return emptyResults()

  const bareQuery = stripLabels(fullQuery)
  const explicitJuz = labelledQuery(fullQuery, 'الجزء') ?? labelledQuery(fullQuery, 'جزء')
  const explicitHizb = labelledQuery(fullQuery, 'الحزب') ?? labelledQuery(fullQuery, 'حزب')
  const explicitQuarter = labelledQuery(fullQuery, 'الربع') ?? labelledQuery(fullQuery, 'ربع')
  const surahNames = new Map(surahs.map((surah) => [surah.number, normalizeSearchText(surah.name)]))
  const surahName = (number: number) => surahs.find((s) => s.number === number)?.name ?? String(number)

  const surahResults: SurahSearchResult[] = []
  for (const surah of surahs) {
    if (surahResults.length >= limits.surah) break
    const haystack = [
      normalizeSearchText(surah.name),
      normalizeSearchText(`سورة ${surah.name}`),
      normalizeSearchText(surah.englishName),
      String(surah.number),
    ]
    if (matchesAny(haystack, bareQuery)) {
      surahResults.push({ surah, page: surahPageMap.get(surah.number) ?? 1 })
    }
  }

  const juzResults: JuzSearchResult[] = []
  for (const item of juz) {
    if (juzResults.length >= limits.juz) break
    const surahsInJuz = Object.keys(item.verses).map((num) => surahNames.get(Number(num)) ?? '')
    const haystack = explicitJuz
      ? [String(item.id)]
      : [normalizeSearchText(`الجزء ${item.id}`), String(item.id), ...surahsInJuz]
    if (matchesAny(haystack, explicitJuz ?? bareQuery)) {
      const firstSurah = Number(Object.keys(item.verses)[0])
      juzResults.push({
        juz: item,
        page: juzPageMap.get(item.id) ?? 1,
        surahName: surahName(firstSurah),
        startVerse: Object.values(item.verses)[0]?.[0] ?? 1,
      })
    }
  }

  const hizbResults: HizbSearchResult[] = []
  for (const hizb of hizbs) {
    if (hizbResults.length >= limits.hizb) break
    const name = surahNames.get(hizb.surah) ?? ''
    let haystack: string[]
    let query = bareQuery
    if (explicitHizb) {
      haystack = [String(hizb.hizb)]
      query = explicitHizb
    } else if (explicitQuarter) {
      haystack = [String(hizb.quarter)]
      query = explicitQuarter
    } else {
      haystack = [
        normalizeSearchText(`الحزب ${hizb.hizb}`),
        normalizeSearchText(`الربع ${hizb.quarter}`),
        String(hizb.hizb),
        String(hizb.quarter),
        name,
      ]
    }
    if (matchesAny(haystack, query)) {
      hizbResults.push({
        hizb,
        page: pageForVerse(hizb.surah, hizb.ayah, pageData),
        surahName: surahName(hizb.surah),
      })
    }
  }

  const verseResults: VerseSearchResult[] = []
  const seen = new Set<string>()
  const addVerse = (verse: QuranVerseText) => {
    const key = `${verse.surah_number}:${verse.verse_number}`
    if (seen.has(key) || verseResults.length >= limits.verse) return
    seen.add(key)
    verseResults.push({
      verse,
      page: pageForVerse(verse.surah_number, verse.verse_number, pageData),
      surahName: surahName(verse.surah_number),
    })
  }

  if (index) searchVerses(index, fullQuery, limits.verse).forEach(addVerse)
  if (notes && verseResults.length < limits.verse) {
    for (const [key, text] of Object.entries(notes)) {
      if (verseResults.length >= limits.verse) break
      if (!text || !normalizeSearchText(text).includes(fullQuery)) continue
      const [surah, verse] = key.split(':').map(Number)
      const match = index?.verses.find((v) => v.surah_number === surah && v.verse_number === verse)
      if (match) addVerse(match)
    }
  }

  return { surahs: surahResults, juz: juzResults, hizbs: hizbResults, verses: verseResults }
}

export function countSearchResults(results: QuranSearchResults): number {
  return results.surahs.length + results.juz.length + results.hizbs.length + results.verses.length
}

export { buildNormalizedVerseIndex }
