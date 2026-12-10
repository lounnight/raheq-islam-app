/**
 * Ayah-level recitation timing model.
 *
 * Ported from the website (lib/quran/ayah-timing.ts) so the mobile reader uses
 * the exact same source of truth: Quran.com API v4 `chapter_recitations`.
 * One continuous audio file per surah with absolute ayah boundaries — no
 * invented per-verse timings and no word-level segments.
 */

export type QuranAyahTiming = {
  surah: number
  ayah: number
  /** Start of the ayah inside the surah audio file (seconds). Real upstream data only. */
  startTime: number
  /**
   * End of the ayah inside the surah audio file (seconds), or null when the
   * upstream payload does not provide one. Never estimated: verse tracking uses
   * `startTime` boundaries exclusively.
   */
  endTime: number | null
}

export type QuranSurahTiming = {
  reciter: string
  surah: number
  audioUrl: string
  fileSize: number
  ayahs: QuranAyahTiming[]
}

export type QuranTimingAyahPayload = {
  ayah: number
  startMs: number
  /** Null when the source omits an end timestamp; never filled with a guess. */
  endMs: number | null
}

export type QuranTimingPayload = {
  reciter: string
  surah: number
  audioUrl: string
  fileSize: number
  ayahs: QuranTimingAyahPayload[]
}

const MS_PER_SECOND = 1000

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Normalize the upstream `chapter_recitations/{reciter}/{surah}?segments=true` payload. */
export function readTimingResponse(
  json: unknown,
  fallbackReciter: string,
  fallbackSurah: number,
): QuranTimingPayload | null {
  if (!isRecord(json)) return null
  const audioFile = json.audio_file ?? json.audioFile
  if (!isRecord(audioFile)) return null

  const audioUrl =
    typeof audioFile.audio_url === 'string'
      ? audioFile.audio_url
      : typeof audioFile.audioUrl === 'string'
        ? audioFile.audioUrl
        : ''
  if (!audioUrl) return null

  const reciter = isFiniteNumber(audioFile.reciter_id)
    ? String(audioFile.reciter_id)
    : fallbackReciter
  const surah = isFiniteNumber(audioFile.chapter_id) ? audioFile.chapter_id : fallbackSurah
  const fileSize = isFiniteNumber(audioFile.file_size) ? Math.max(0, audioFile.file_size) : 0

  const timestamps = Array.isArray(audioFile.timestamps) ? audioFile.timestamps : []
  const ayahs: QuranTimingAyahPayload[] = []
  for (const entry of timestamps) {
    if (!isRecord(entry)) continue
    const verseKey = typeof entry.verse_key === 'string' ? entry.verse_key : ''
    const ayah = Number.parseInt(verseKey.split(':')[1] ?? '', 10)
    if (!Number.isFinite(ayah) || ayah <= 0) continue

    const startMs = isFiniteNumber(entry.timestamp_from) ? entry.timestamp_from : NaN
    if (!Number.isFinite(startMs)) continue
    const rawEndMs = isFiniteNumber(entry.timestamp_to) ? entry.timestamp_to : null
    ayahs.push({ ayah, startMs, endMs: rawEndMs !== null && rawEndMs > startMs ? rawEndMs : null })
  }

  // The upstream `timestamps` array is not guaranteed to be in recitation
  // order. Some reciters (e.g. Mujawwad) return later ayahs before 2:1. Sorting
  // by ayah in that case destroys the monotonic start boundaries and makes
  // position lookup jump to the wrong ayah for minutes at a time. The real
  // audio order is defined by the upstream start timestamps, so normalize by
  // startMs and validate that the ayah labels still increase in that order.
  ayahs.sort((a, b) => a.startMs - b.startMs || a.ayah - b.ayah)
  return { reciter, surah, audioUrl, fileSize, ayahs }
}

export function buildSurahTiming(payload: QuranTimingPayload): QuranSurahTiming {
  const ayahs = payload.ayahs.map((entry) => ({
    surah: payload.surah,
    ayah: entry.ayah,
    startTime: entry.startMs / MS_PER_SECOND,
    endTime: entry.endMs === null ? null : entry.endMs / MS_PER_SECOND,
  }))
  ayahs.sort((a, b) => a.startTime - b.startTime || a.ayah - b.ayah)
  return {
    reciter: payload.reciter,
    surah: payload.surah,
    audioUrl: payload.audioUrl,
    fileSize: payload.fileSize,
    ayahs,
  }
}

/** Index of the last timing whose startTime <= time (-1 when time precedes all). */
export function findLastStartedIndex<T extends { startTime: number }>(
  items: readonly T[],
  time: number,
): number {
  if (!items.length || !Number.isFinite(time)) return -1
  if (time < items[0].startTime) return -1
  let low = 0
  let high = items.length - 1
  let found = 0
  while (low <= high) {
    const mid = (low + high) >> 1
    if (items[mid].startTime <= time) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
}

/** Active ayah at a playback position; the previous ayah stays active in pauses. */
export function findAyahAt(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  time: number,
): QuranAyahTiming | null {
  const index = findLastStartedIndex(timing.ayahs, time)
  return index < 0 ? null : timing.ayahs[index]
}

export function findAyahTiming(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  ayah: number,
): QuranAyahTiming | null {
  return timing.ayahs.find((entry) => entry.ayah === ayah) ?? null
}

export function nextAyahTiming(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  ayah: number,
): QuranAyahTiming | null {
  const index = timing.ayahs.findIndex((entry) => entry.ayah === ayah)
  return index < 0 ? null : timing.ayahs[index + 1] ?? null
}

export function previousAyahTiming(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  ayah: number,
): QuranAyahTiming | null {
  const index = timing.ayahs.findIndex((entry) => entry.ayah === ayah)
  return index <= 0 ? null : timing.ayahs[index - 1]
}

/**
 * Exact ayah-level navigation target. Every `seek` carries a real start time
 * from the upstream timing payload; no position is ever estimated. Cross-surah
 * targets carry no invented time — the caller loads the next surah's timing.
 */
export type AyahNavigationTarget =
  | { type: 'seek'; ayah: number; startTime: number }
  | { type: 'surah'; surah: number; startAyah: number | null }
  | { type: 'none' }

export function resolveNextAyahTarget(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  ayah: number,
  surah: number,
  hasNextSurah: boolean,
): AyahNavigationTarget {
  const index = timing.ayahs.findIndex((entry) => entry.ayah === ayah)
  // The ayah must exist in real timing data before we navigate anywhere.
  if (index < 0) return { type: 'none' }
  const next = timing.ayahs[index + 1]
  if (next) return { type: 'seek', ayah: next.ayah, startTime: next.startTime }
  if (hasNextSurah) return { type: 'surah', surah: surah + 1, startAyah: null }
  return { type: 'none' }
}

export function resolvePreviousAyahTarget(
  timing: Pick<QuranSurahTiming, 'ayahs'>,
  ayah: number,
  surah: number,
  hasPreviousSurah: boolean,
  previousSurahLastAyah: number | null = null,
): AyahNavigationTarget {
  const index = timing.ayahs.findIndex((entry) => entry.ayah === ayah)
  if (index < 0) return { type: 'none' }
  const previous = timing.ayahs[index - 1]
  if (previous) return { type: 'seek', ayah: previous.ayah, startTime: previous.startTime }
  if (hasPreviousSurah) {
    return { type: 'surah', surah: surah - 1, startAyah: previousSurahLastAyah }
  }
  return { type: 'none' }
}

/**
 * Validate a timing payload before it can drive playback or highlighting.
 * Returns a human-readable reason when the payload must be rejected, or null
 * when every boundary is real, ordered and unambiguous.
 */
export function validateTimingPayload(
  payload: QuranTimingPayload,
  expectedReciter?: string,
  expectedSurah?: number,
): string | null {
  if (!payload.audioUrl) return 'رابط التلاوة غير متوفر'
  if (!Number.isInteger(payload.surah) || payload.surah < 1) return 'رقم السورة غير صالح'
  if (!payload.ayahs.length) return 'لا توجد توقيتات للآيات'
  if (expectedReciter !== undefined && String(payload.reciter) !== String(expectedReciter)) {
    return 'توقيتات التلاوة لا تطابق القارئ المحدد'
  }
  if (expectedSurah !== undefined && payload.surah !== expectedSurah) {
    return 'توقيتات التلاوة لا تطابق السورة المحددة'
  }

  const ayahs = new Set<number>()
  const starts = new Set<number>()
  let previousStart = -1
  let previousAyah = -1
  for (const entry of payload.ayahs) {
    if (!Number.isInteger(entry.ayah) || entry.ayah <= 0) return 'رقم آية غير صالح في بيانات التوقيت'
    if (!Number.isFinite(entry.startMs) || entry.startMs < 0) return 'بداية توقيت غير صالحة'
    if (entry.endMs !== null && (!Number.isFinite(entry.endMs) || entry.endMs < entry.startMs)) {
      return 'نهاية توقيت غير صالحة'
    }
    if (ayahs.has(entry.ayah)) return 'توقيت مكرر للآية'
    if (starts.has(entry.startMs)) return 'بداية توقيت مكررة'
    if (entry.startMs <= previousStart) return 'توقيتات الآيات غير مرتبة'
    // Start-sorted data must still label ayahs in recitation order. Otherwise
    // a position lookup could highlight an ayah the reciter has not reached.
    if (entry.ayah <= previousAyah) return 'توقيتات الآيات غير مرتبة'
    ayahs.add(entry.ayah)
    starts.add(entry.startMs)
    previousStart = entry.startMs
    previousAyah = entry.ayah
  }
  return null
}

/** Human-readable mm:ss for the player UI. */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}
