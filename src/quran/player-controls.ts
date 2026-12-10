/**
 * Decides the exact action and label of every player button from one snapshot.
 * Keeping this pure makes the controls testable without an Android device and
 * prevents competing handlers from dispatching different actions.
 */

import { nextAyahTiming, previousAyahTiming, type QuranSurahTiming } from './ayah-timing.ts'

export type PlayerControlState = {
  surah: number | null
  activeAyah: number | null
  playing: boolean
  timing: Pick<QuranSurahTiming, 'ayahs'> | null
  totalSurahs: number
  /** False while a source is loading or failed; navigation waits for real timing. */
  sourceReady?: boolean
}

export type PlayerControls = {
  playAction: 'play' | 'pause'
  playLabel: string
  canPlay: boolean
  canPause: boolean
  canGoNext: boolean
  canGoPrevious: boolean
  nextLabel: string
  previousLabel: string
}

export function resolvePlayerControls(state: PlayerControlState): PlayerControls {
  const { surah, activeAyah, playing, timing, totalSurahs, sourceReady } = state
  const hasTiming = sourceReady !== false && !!timing && timing.ayahs.length > 0
  const hasNext = !!activeAyah && hasTiming && (
    !!nextAyahTiming(timing!, activeAyah) || (surah ?? 0) < totalSurahs
  )
  const hasPrevious = !!activeAyah && hasTiming && (
    !!previousAyahTiming(timing!, activeAyah) || (surah ?? 1) > 1
  )

  return {
    playAction: playing ? 'pause' : 'play',
    playLabel: playing ? 'إيقاف مؤقت' : 'تشغيل',
    canPlay: !playing,
    canPause: playing,
    canGoNext: hasNext,
    canGoPrevious: hasPrevious,
    nextLabel: 'الآية التالية',
    previousLabel: 'الآية السابقة',
  }
}
