/**
 * Pure playback decision layer.
 *
 * This module contains no native modules and no side effects. It converts real
 * upstream ayah timing into explicit transport targets. Every returned target
 * either carries a real `startTime` from the reciter's timing payload or is
 * rejected with a reason — no estimated or invented position is ever produced.
 *
 * Keeping these decisions pure makes rapid-command behaviour testable on a host
 * machine and gives the audio engine one authoritative source for:
 * - where playback must start
 * - which ayah the navigation cursor will land on next
 * - whether an adjacent surah timing payload must be loaded first
 */

import { findAyahTiming, type QuranSurahTiming } from './ayah-timing.ts'

export type AyahTimingSource = Pick<QuranSurahTiming, 'surah' | 'ayahs'>
export type AyahCursor = { surah: number; ayah: number | null }
export type NavigationDirection = 1 | -1

/**
 * FIFO queue for native transport commands. Every enqueued task runs exactly
 * once and in order; nothing is dropped because a newer command arrived. A
 * hard stop/release invalidates the chain externally via an epoch check.
 */
export class SerialCommandQueue {
  private tail: Promise<void> = Promise.resolve()
  private active = 0

  get pending(): number {
    return this.active
  }

  run<T>(task: () => Promise<T>): Promise<T> {
    this.active += 1
    const result = this.tail.then(task)
    this.tail = result.then(
      () => { this.active -= 1 },
      () => { this.active -= 1 },
    )
    return result
  }
}

export type StartResolution =
  | { type: 'exact'; cursor: AyahCursor; startTime: number }
  | { type: 'fromStart'; cursor: AyahCursor; startTime: number; fallback: boolean }
  | { type: 'blocked'; reason: string }

export type NavigationResolution =
  | { type: 'seek'; cursor: AyahCursor; startTime: number }
  | { type: 'source'; cursor: AyahCursor; surah: number; startAyah: number }
  | { type: 'blocked'; reason: string }

/** Resolve a requested starting ayah against validated real timing data. */
export function resolveStartTarget(
  timing: AyahTimingSource,
  requestedAyah: number | null,
  options: { allowFallbackStart?: boolean } = {},
): StartResolution {
  const first = timing.ayahs[0]
  if (!first) return { type: 'blocked', reason: 'لا توجد توقيتات دقيقة لهذه التلاوة' }

  const fromStart: StartResolution = {
    type: 'fromStart',
    cursor: { surah: timing.surah, ayah: first.ayah },
    startTime: first.startTime,
    fallback: requestedAyah !== null,
  }

  if (requestedAyah === null) return fromStart

  const exact = findAyahTiming(timing, requestedAyah)
  if (exact) {
    return {
      type: 'exact',
      cursor: { surah: timing.surah, ayah: requestedAyah },
      startTime: exact.startTime,
    }
  }

  // A reciter may omit an ayah. Falling back to the surah's first *real*
  // boundary is allowed only for an explicit source switch, and the caller must
  // derive the highlight from the resulting position instead of keeping the
  // unavailable requested ayah.
  return options.allowFallbackStart
    ? fromStart
    : { type: 'blocked', reason: 'لا توجد توقيتات دقيقة للآية المحددة' }
}

/**
 * Index used by navigation. A null cursor ayah means "this surah has just been
 * loaded and playback will begin at its first timed ayah".
 */
export function navigationIndexForCursor(cursor: AyahCursor, timing: AyahTimingSource): number {
  if (!timing.ayahs.length) return -1
  if (cursor.surah !== timing.surah) return -1
  if (cursor.ayah === null) return 0
  return timing.ayahs.findIndex((entry) => entry.ayah === cursor.ayah)
}

/** Avoid loading an adjacent surah when the next step stays inside this surah. */
export function navigationNeedsAdjacentTiming(options: {
  cursor: AyahCursor
  timing: AyahTimingSource
  direction: NavigationDirection
}): boolean {
  const index = navigationIndexForCursor(options.cursor, options.timing)
  if (index < 0) return false
  const target = index + options.direction
  return target < 0 || target >= options.timing.ayahs.length
}

/**
 * Resolve one Next/Previous step. `adjacentTiming` is required only when the
 * step crosses a surah boundary and is checked explicitly by the caller.
 */
export function resolveNavigationStep(options: {
  cursor: AyahCursor
  timing: AyahTimingSource
  direction: NavigationDirection
  adjacentTiming: AyahTimingSource | null
  totalSurahs: number
}): NavigationResolution {
  const { cursor, timing, direction, adjacentTiming, totalSurahs } = options
  const index = navigationIndexForCursor(cursor, timing)
  if (index < 0) {
    return { type: 'blocked', reason: 'لا يمكن تحديد موضع التلاوة بدقة الآن' }
  }

  const targetIndex = index + direction
  if (targetIndex >= 0 && targetIndex < timing.ayahs.length) {
    const entry = timing.ayahs[targetIndex]!
    return {
      type: 'seek',
      cursor: { surah: timing.surah, ayah: entry.ayah },
      startTime: entry.startTime,
    }
  }

  const adjacentSurah = cursor.surah + direction
  if (adjacentSurah < 1 || adjacentSurah > totalSurahs) {
    return { type: 'blocked', reason: direction > 0 ? 'هذه آخر سورة في القرآن' : 'هذه أول سورة في القرآن' }
  }

  if (!adjacentTiming || adjacentTiming.surah !== adjacentSurah || !adjacentTiming.ayahs.length) {
    return {
      type: 'blocked',
      reason: direction > 0
        ? 'لا تتوفر توقيتات دقيقة للسورة التالية'
        : 'لا تتوفر توقيتات دقيقة للسورة السابقة',
    }
  }

  const boundary = direction > 0 ? adjacentTiming.ayahs[0]! : adjacentTiming.ayahs[adjacentTiming.ayahs.length - 1]!
  return {
    type: 'source',
    cursor: { surah: adjacentSurah, ayah: boundary.ayah },
    surah: adjacentSurah,
    startAyah: boundary.ayah,
  }
}

/** Cursor used when a surah starts from its first real timing entry. */
export function cursorForSourceStart(surah: number): AyahCursor {
  return { surah, ayah: null }
}
