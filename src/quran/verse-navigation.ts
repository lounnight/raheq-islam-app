/**
 * Pure verse navigation across surah boundaries, driven by real verse counts.
 * No timing, no playback state, no side effects — easy to unit test and safe
 * to use from any UI layer (reader, tafsir, search).
 */

export type VerseCounts = Map<number, number> // surah number → number of ayahs

/** The Quran has 114 surahs. */
export const TOTAL_SURAHS = 114

/** Build surah → ayah count from surah metadata fetched from the upstream source. */
export function buildVerseCounts(surahs: { number: number; numberOfAyahs: number }[]): VerseCounts {
  const counts = new Map<number, number>()
  for (const surah of surahs) {
    if (surah.number >= 1 && surah.number <= TOTAL_SURAHS && Number.isInteger(surah.numberOfAyahs) && surah.numberOfAyahs > 0) {
      counts.set(surah.number, surah.numberOfAyahs)
    }
  }
  return counts
}

/** The next ayah after `surah:verse`, or null at the end of the Quran. */
export function nextVerseOf(surah: number, verse: number, counts: VerseCounts): { surah: number; verse: number } | null {
  const total = counts.get(surah)
  if (!total || verse < 1 || verse > total) return null
  if (verse < total) return { surah, verse: verse + 1 }
  for (let next = surah + 1; next <= TOTAL_SURAHS; next++) {
    const nextTotal = counts.get(next)
    if (nextTotal && nextTotal > 0) return { surah: next, verse: 1 }
  }
  return null
}

/** The previous ayah before `surah:verse`, or null at the start of the Quran. */
export function previousVerseOf(surah: number, verse: number, counts: VerseCounts): { surah: number; verse: number } | null {
  const total = counts.get(surah)
  if (!total || verse < 1 || verse > total) return null
  if (verse > 1) return { surah, verse: verse - 1 }
  for (let prev = surah - 1; prev >= 1; prev--) {
    const prevTotal = counts.get(prev)
    if (prevTotal && prevTotal > 0) return { surah: prev, verse: prevTotal }
  }
  return null
}