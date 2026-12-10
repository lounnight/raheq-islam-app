import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildSurahTiming,
  readTimingResponse,
  validateTimingPayload,
  type QuranSurahTiming,
} from '../src/quran/ayah-timing.ts'
import {
  hasVisiblePlaybackChange,
  resolveActiveAyah,
  resolveFollowPage,
  resolveHighlightAyah,
  type PlaybackViewSnapshot,
} from '../src/quran/playback-sync.ts'
import { resolvePlayerControls } from '../src/quran/player-controls.ts'

const timingPayload = readTimingResponse({
  audio_file: {
    audio_url: 'https://example.test/audio.mp3',
    file_size: 4096,
    reciter_id: 7,
    chapter_id: 2,
    timestamps: [
      { verse_key: '2:1', timestamp_from: 0, timestamp_to: 2000 },
      { verse_key: '2:2', timestamp_from: 2000 },
      { verse_key: '2:3', timestamp_from: 6000 },
    ],
  },
}, '7', 2)!
const timing: QuranSurahTiming = buildSurahTiming(timingPayload)

const pageData = [
  { surah: 1, start: 1, end: 7 },
  { surah: 2, start: 1, end: 5 },
  { surah: 2, start: 6, end: 20 },
]

const snapshot = (overrides: Partial<PlaybackViewSnapshot> = {}): PlaybackViewSnapshot => ({
  reciter: '7',
  surah: 2,
  surahName: 'سورة البقرة',
  playing: true,
  activeAyah: 2,
  targetAyah: 2,
  sourceReady: true,
  timing,
  isLoading: false,
  notice: null,
  error: null,
  ...overrides,
})

test('position ticks do not invalidate the React playback snapshot', () => {
  const previous = snapshot()
  // currentTime/duration are intentionally not part of the visible snapshot.
  const next = snapshot({ activeAyah: 2, timing })
  assert.equal(hasVisiblePlaybackChange(previous, next), false)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ activeAyah: 3 })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ playing: false })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ isLoading: true })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ error: 'خطأ' })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ timing: null })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ targetAyah: 3 })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ sourceReady: false })), true)
  assert.equal(hasVisiblePlaybackChange(previous, snapshot({ notice: 'تنبيه' })), true)
})

test('active ayah is derived from real timing boundaries only', () => {
  assert.equal(resolveActiveAyah(null, 3), null)
  assert.equal(resolveActiveAyah(timing, -1), null)
  assert.equal(resolveActiveAyah(timing, 0), 1)
  assert.equal(resolveActiveAyah(timing, 1.999), 1)
  assert.equal(resolveActiveAyah(timing, 2), 2)
  assert.equal(resolveActiveAyah(timing, 5.999), 2)
  assert.equal(resolveActiveAyah(timing, 6), 3)
})

test('a late status tick jumps straight to the ayah at the real position', () => {
  // The old seek latch could keep showing ayah 2 for up to 1.2s after playback
  // had already crossed into ayah 3. Every native tick must resolve independently.
  const positions = [0, 1.999, 2, 5.999, 6, 2, 6]
  const expected = [1, 1, 2, 2, 3, 2, 3]
  assert.deepEqual(
    positions.map((position) => resolveHighlightAyah({ timing, positionSeconds: position })),
    expected,
  )
})

test('different reciter timings resolve independently at the same native position', () => {
  const fastTiming: QuranSurahTiming = buildSurahTiming(readTimingResponse({
    audio_file: {
      audio_url: 'https://example.test/fast.mp3',
      file_size: 1024,
      reciter_id: 9,
      chapter_id: 2,
      timestamps: [
        { verse_key: '2:1', timestamp_from: 0 },
        { verse_key: '2:2', timestamp_from: 1500 },
        { verse_key: '2:3', timestamp_from: 3000 },
      ],
    },
  }, '9', 2)!)

  assert.equal(resolveHighlightAyah({ timing, positionSeconds: 2 }), 2)
  assert.equal(resolveHighlightAyah({ timing: fastTiming, positionSeconds: 2 }), 2)
  assert.equal(resolveHighlightAyah({ timing, positionSeconds: 2.5 }), 2)
  assert.equal(resolveHighlightAyah({ timing: fastTiming, positionSeconds: 2.5 }), 2)
  assert.equal(resolveHighlightAyah({ timing, positionSeconds: 3.5 }), 2)
  assert.equal(resolveHighlightAyah({ timing: fastTiming, positionSeconds: 3.5 }), 3)
  assert.equal(hasVisiblePlaybackChange(snapshot(), snapshot({ reciter: '9', timing: fastTiming })), true)
})

test('dismissing the player suspends highlighting and following until a new target', () => {
  const suspended = { timing, positionSeconds: 6, highlightEnabled: false }
  assert.equal(resolveHighlightAyah(suspended), null)
  assert.equal(resolveHighlightAyah({ ...suspended, highlightEnabled: true }), 3)
  assert.equal(resolveFollowPage({
    pageData,
    playing: true,
    surah: 2,
    activeAyah: 3,
    currentPage: 1,
    followEnabled: false,
  }), null)
})

test('follow page ignores paused/unknown locations and crosses surah boundaries', () => {
  assert.equal(resolveFollowPage({
    pageData, playing: false, surah: 2, activeAyah: 3, currentPage: 2,
  }), null)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: null, activeAyah: 3, currentPage: 2,
  }), null)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: 2, activeAyah: null, currentPage: 2,
  }), null)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: 2, activeAyah: 3, currentPage: 2,
  }), null)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: 2, activeAyah: 3, currentPage: 1,
  }), 2)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: 2, activeAyah: 8, currentPage: 1,
  }), 3)
  assert.equal(resolveFollowPage({
    pageData, playing: true, surah: 99, activeAyah: 1, currentPage: 1,
  }), null)
})

test('manual browsing suspends following, while a completed seek may follow while paused', () => {
  const follow = { pageData, surah: 2, activeAyah: 3, currentPage: 1 }
  assert.equal(resolveFollowPage({ ...follow, playing: true, followEnabled: false }), null)
  assert.equal(resolveFollowPage({ ...follow, playing: false }), null)
  assert.equal(resolveFollowPage({ ...follow, playing: false, allowPaused: true }), 2)
})

test('timing validation rejects malformed or mismatched real timing data', () => {
  assert.equal(validateTimingPayload(timingPayload, '7', 2), null)
  assert.equal(validateTimingPayload(timingPayload, '9', 2), 'توقيتات التلاوة لا تطابق القارئ المحدد')
  assert.equal(validateTimingPayload(timingPayload, '7', 3), 'توقيتات التلاوة لا تطابق السورة المحددة')
  assert.equal(validateTimingPayload({ ...timingPayload, ayahs: [] }), 'لا توجد توقيتات للآيات')
  assert.equal(validateTimingPayload({
    ...timingPayload,
    ayahs: [
      { ayah: 1, startMs: 0, endMs: null },
      { ayah: 1, startMs: 2000, endMs: null },
    ],
  }), 'توقيت مكرر للآية')
  assert.equal(validateTimingPayload({
    ...timingPayload,
    ayahs: [
      { ayah: 1, startMs: 2000, endMs: null },
      { ayah: 2, startMs: 1000, endMs: null },
    ],
  }), 'توقيتات الآيات غير مرتبة')
})

test('missing timestamp_to stays null and never becomes an invented end time', () => {
  assert.equal(timing.ayahs[1]?.endTime, null)
})

test('player controls derive one action and one label from playback state', () => {
  const base = {
    surah: 2,
    activeAyah: 2,
    timing,
    totalSurahs: 114,
  }
  const playing = resolvePlayerControls({ ...base, playing: true })
  assert.equal(playing.playAction, 'pause')
  assert.equal(playing.playLabel, 'إيقاف مؤقت')
  assert.equal(playing.canPlay, false)
  assert.equal(playing.canPause, true)
  assert.equal(playing.canGoNext, true)
  assert.equal(playing.canGoPrevious, true)

  const paused = resolvePlayerControls({ ...base, playing: false })
  assert.equal(paused.playAction, 'play')
  assert.equal(paused.playLabel, 'تشغيل')
  assert.equal(paused.canPlay, true)

  const noTiming = resolvePlayerControls({ ...base, timing: null, playing: false })
  assert.equal(noTiming.canGoNext, false)
  assert.equal(noTiming.canGoPrevious, false)
  assert.equal(noTiming.canPlay, true)

  const firstAyah = resolvePlayerControls({ ...base, activeAyah: 1, playing: false })
  assert.equal(firstAyah.canGoPrevious, true) // crosses into the previous surah

  const lastSurah = resolvePlayerControls({
    ...base,
    surah: 114,
    activeAyah: 3,
    playing: false,
  })
  assert.equal(lastSurah.canGoNext, false)
})
