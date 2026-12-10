import assert from 'node:assert/strict'
import test from 'node:test'

import { buildSurahTiming, readTimingResponse } from '../src/quran/ayah-timing.ts'
import { resolvePlayerControls } from '../src/quran/player-controls.ts'

const payload = readTimingResponse({
  audio_file: {
    audio_url: 'https://example.test/2.mp3',
    reciter_id: 7,
    chapter_id: 2,
    timestamps: [
      { verse_key: '2:1', timestamp_from: 0 },
      { verse_key: '2:2', timestamp_from: 5000 },
      { verse_key: '2:3', timestamp_from: 10000 },
    ],
  },
}, '7', 2)
const timing = buildSurahTiming(payload!)

const base = {
  surah: 2,
  activeAyah: 2,
  playing: false,
  timing,
  totalSurahs: 114,
}

test('player controls expose one action and valid neighbours', () => {
  const controls = resolvePlayerControls(base)
  assert.equal(controls.playAction, 'play')
  assert.equal(controls.playLabel, 'تشغيل')
  assert.equal(controls.canGoPrevious, true)
  assert.equal(controls.canGoNext, true)
  assert.equal(resolvePlayerControls({ ...base, playing: true }).playAction, 'pause')
})

test('navigation is disabled until a real source with timing is ready', () => {
  const controls = resolvePlayerControls({ ...base, sourceReady: false })
  assert.equal(controls.canGoPrevious, false)
  assert.equal(controls.canGoNext, false)
  assert.equal(controls.previousLabel, 'الآية السابقة')
  assert.equal(controls.nextLabel, 'الآية التالية')
  // Play stays enabled so a failed source can be retried.
  assert.equal(controls.playAction, 'play')
})

test('first and last ayahs disable the corresponding neighbour only', () => {
  // At the first ayah of surah 1 there is no previous surah to cross into.
  assert.equal(resolvePlayerControls({ ...base, surah: 1, activeAyah: 1 }).canGoPrevious, false)
  // At the last ayah of the final surah there is no next surah to cross into.
  assert.equal(resolvePlayerControls({
    ...base,
    surah: 114,
    activeAyah: 3,
    timing: { ayahs: timing.ayahs },
  }).canGoNext, false)
})
