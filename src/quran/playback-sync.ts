/**
 * Pure synchronization rules shared by the audio engine, the reader and unit
 * tests. No native modules and no side effects live here.
 */

import { findAyahAt, type QuranSurahTiming } from './ayah-timing.ts'
import { isValidPage } from './data.ts'

/** Fields that are safe to compare when deciding whether React must re-render. */
export type PlaybackViewSnapshot = {
  reciter: string
  surah: number | null
  surahName: string | null
  playing: boolean
  activeAyah: number | null
  targetAyah: number | null
  sourceReady: boolean
  timing: Pick<QuranSurahTiming, 'ayahs'> | null
  isLoading: boolean
  notice: string | null
  error: string | null
}

/**
 * Playback position changes many times per second. It is tracked internally for
 * accurate ayah lookup but must not invalidate UI snapshots on every tick.
 */
export function hasVisiblePlaybackChange(
  previous: PlaybackViewSnapshot,
  next: PlaybackViewSnapshot,
): boolean {
  return (
    previous.reciter !== next.reciter
    || previous.surah !== next.surah
    || previous.surahName !== next.surahName
    || previous.playing !== next.playing
    || previous.activeAyah !== next.activeAyah
    || previous.targetAyah !== next.targetAyah
    || previous.sourceReady !== next.sourceReady
    || previous.timing !== next.timing
    || previous.isLoading !== next.isLoading
    || previous.notice !== next.notice
    || previous.error !== next.error
  )
}

/** The highlighted ayah is always derived from the real audio position. */
export function resolveActiveAyah(
  timing: Pick<QuranSurahTiming, 'ayahs'> | null,
  positionSeconds: number,
): number | null {
  if (!timing || !timing.ayahs.length) return null
  return findAyahAt(timing, positionSeconds)?.ayah ?? null
}

/**
 * Dismissing the player suspends temporary recitation highlighting. Audio may
 * keep playing in the background, but no late status tick, reconnect or
 * foreground event may restore the old highlight until a new transport target is
 * created. Bookmarks are stored separately and are never affected here.
 */
export function resolveHighlightAyah(options: {
  timing: Pick<QuranSurahTiming, 'ayahs'> | null
  positionSeconds: number
  highlightEnabled?: boolean
}): number | null {
  if (options.highlightEnabled === false) return null
  return resolveActiveAyah(options.timing, options.positionSeconds)
}

/** Resolve the Mushaf page that must follow the currently recited ayah. */
export function resolveFollowPage(options: {
  pageData: { surah: number; start: number; end: number }[]
  playing: boolean
  surah: number | null
  activeAyah: number | null
  currentPage: number
  /** Manual browsing temporarily disables following without stopping audio. */
  followEnabled?: boolean
  /** A completed seek should move the reader even while paused. */
  allowPaused?: boolean
}): number | null {
  const { pageData, playing, surah, activeAyah, currentPage, followEnabled, allowPaused } = options
  if (followEnabled === false) return null
  if ((!playing && !allowPaused) || !surah || !activeAyah || !pageData.length) return null
  const index = pageData.findIndex((entry) =>
    entry.surah === surah && activeAyah >= entry.start && activeAyah <= entry.end)
  if (index < 0) return null
  const target = index + 1
  return isValidPage(target) && target !== currentPage ? target : null
}
