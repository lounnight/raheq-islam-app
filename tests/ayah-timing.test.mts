import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildSurahTiming,
  findAyahAt,
  findAyahTiming,
  formatAudioTime,
  nextAyahTiming,
  previousAyahTiming,
  readTimingResponse,
  resolveNextAyahTarget,
  resolvePreviousAyahTarget,
  validateTimingPayload,
} from '../src/quran/ayah-timing.ts'

const response = {
  audio_file: {
    audio_url: 'https://example.test/audio.mp3',
    file_size: 2048,
    reciter_id: 7,
    chapter_id: 2,
    timestamps: [
      { verse_key: '2:3', timestamp_from: 6000, timestamp_to: 9000 },
      { verse_key: '2:1', timestamp_from: 0, timestamp_to: 2000 },
      { verse_key: '2:2', timestamp_from: 2000, timestamp_to: 6000 },
      { verse_key: 'bad', timestamp_from: 100, timestamp_to: 200 },
      { verse_key: '2:4', timestamp_from: 'bad', timestamp_to: 9000 },
    ],
  },
}

test('readTimingResponse uses real upstream timestamp fields and ignores bad entries', () => {
  const payload = readTimingResponse(response, '1', 1)
  assert.ok(payload)
  assert.equal(payload.reciter, '7')
  assert.equal(payload.surah, 2)
  assert.equal(payload.audioUrl, 'https://example.test/audio.mp3')
  assert.equal(payload.fileSize, 2048)
  assert.deepEqual(payload.ayahs.map((ayah) => ayah.ayah), [1, 2, 3])
  assert.deepEqual(payload.ayahs.map((ayah) => ayah.startMs), [0, 2000, 6000])
})

test('upstream timestamps that start mid-surah are normalized by real start order', () => {
  // Mirrors a real Mujawwad payload where 2:27 appears before 2:1. Sorting by
  // ayah used to break every start boundary until the reciter reached 2:27.
  const payload = readTimingResponse({
    audio_file: {
      audio_url: 'https://example.test/mujawwad.mp3',
      reciter_id: 8,
      chapter_id: 2,
      timestamps: [
        { verse_key: '2:27', timestamp_from: 1100800, timestamp_to: 1161460 },
        { verse_key: '2:28', timestamp_from: 1161460, timestamp_to: 1200170 },
        { verse_key: '2:1', timestamp_from: 0, timestamp_to: 6000 },
        { verse_key: '2:2', timestamp_from: 6000, timestamp_to: 1100800 },
      ],
    },
  }, '8', 2)
  assert.ok(payload)
  assert.deepEqual(payload.ayahs.map((ayah) => ayah.ayah), [1, 2, 27, 28])
  assert.deepEqual(payload.ayahs.map((ayah) => ayah.startMs), [0, 6000, 1100800, 1161460])
})

test('validation rejects start-sorted data whose ayah labels are ambiguous', () => {
  const ambiguous = {
    reciter: '8',
    surah: 2,
    audioUrl: 'https://example.test/bad.mp3',
    fileSize: 1,
    ayahs: [
      { ayah: 1, startMs: 0, endMs: 1000 },
      { ayah: 3, startMs: 1000, endMs: 2000 },
      { ayah: 2, startMs: 2000, endMs: 3000 },
    ],
  }
  assert.match(validateTimingPayload(ambiguous)!, /توقيتات الآيات غير مرتبة/)
})

test('readTimingResponse returns null when audio metadata is missing', () => {
  assert.equal(readTimingResponse({}, '7', 1), null)
  assert.equal(readTimingResponse({ audio_file: { timestamps: [] } }, '7', 1), null)
})

test('buildSurahTiming converts milliseconds to seconds and keeps order', () => {
  const payload = readTimingResponse(response, '7', 2)!
  const timing = buildSurahTiming(payload)
  assert.deepEqual(timing.ayahs.map((ayah) => [ayah.ayah, ayah.startTime, ayah.endTime]), [
    [1, 0, 2],
    [2, 2, 6],
    [3, 6, 9],
  ])
})

test('findAyahAt uses start boundaries and never invents an ayah gap', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.equal(findAyahAt(timing, -1), null)
  assert.equal(findAyahAt(timing, 0)?.ayah, 1)
  assert.equal(findAyahAt(timing, 1.999)?.ayah, 1)
  assert.equal(findAyahAt(timing, 2)?.ayah, 2)
  assert.equal(findAyahAt(timing, 6)?.ayah, 3)
  assert.equal(findAyahAt(timing, 60)?.ayah, 3)
})

test('ayah navigation helpers only return real timing entries', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.equal(findAyahTiming(timing, 2)?.startTime, 2)
  assert.equal(findAyahTiming(timing, 99), null)
  assert.equal(nextAyahTiming(timing, 1)?.ayah, 2)
  assert.equal(nextAyahTiming(timing, 3), null)
  assert.equal(previousAyahTiming(timing, 3)?.ayah, 2)
  assert.equal(previousAyahTiming(timing, 1), null)
})

test('next ayah target uses the real start time from timing data', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.deepEqual(resolveNextAyahTarget(timing, 1, 2, true), {
    type: 'seek',
    ayah: 2,
    startTime: 2,
  })
  assert.deepEqual(resolveNextAyahTarget(timing, 2, 2, true), {
    type: 'seek',
    ayah: 3,
    startTime: 6,
  })
})

test('next target crosses surahs only after the last timed ayah', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.deepEqual(resolveNextAyahTarget(timing, 3, 2, true), {
    type: 'surah',
    surah: 3,
    startAyah: null,
  })
  assert.deepEqual(resolveNextAyahTarget(timing, 3, 2, false), { type: 'none' })
})

test('previous target uses real timing and the last ayah of the previous surah', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.deepEqual(resolvePreviousAyahTarget(timing, 3, 2, true, null), {
    type: 'seek',
    ayah: 2,
    startTime: 2,
  })
  assert.deepEqual(resolvePreviousAyahTarget(timing, 1, 2, true, 286), {
    type: 'surah',
    surah: 1,
    startAyah: 286,
  })
  assert.deepEqual(resolvePreviousAyahTarget(timing, 1, 2, false, null), { type: 'none' })
})

test('navigation never invents timing for an ayah absent from the payload', () => {
  const timing = buildSurahTiming(readTimingResponse(response, '7', 2)!)
  assert.deepEqual(resolveNextAyahTarget(timing, 99, 2, true), { type: 'none' })
  assert.deepEqual(resolvePreviousAyahTarget(timing, 99, 2, true, 286), { type: 'none' })
})

test('a middle ayah start resolves to its exact timestamp, not the surah start', () => {
  const payload = readTimingResponse({
    audio_file: {
      audio_url: 'https://example.test/middle.mp3',
      timestamps: [
        { verse_key: '5:1', timestamp_from: 0, timestamp_to: 1000 },
        { verse_key: '5:2', timestamp_from: 1000, timestamp_to: 2000 },
        { verse_key: '5:3', timestamp_from: 2000, timestamp_to: 3000 },
        { verse_key: '5:4', timestamp_from: 3000, timestamp_to: 4500 },
        { verse_key: '5:5', timestamp_from: 4500, timestamp_to: 6000 },
      ],
    },
  }, '7', 5)!
  const timing = buildSurahTiming(payload)
  assert.equal(findAyahTiming(timing, 4)?.startTime, 3)
  assert.equal(findAyahAt(timing, 3)?.ayah, 4)
  assert.deepEqual(resolveNextAyahTarget(timing, 4, 5, true), {
    type: 'seek',
    ayah: 5,
    startTime: 4.5,
  })
})

test('formatAudioTime renders mm:ss', () => {
  assert.equal(formatAudioTime(0), '0:00')
  assert.equal(formatAudioTime(65.9), '1:05')
  assert.equal(formatAudioTime(Number.NaN), '0:00')
})
