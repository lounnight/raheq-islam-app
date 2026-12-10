import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildSurahTiming,
  readTimingResponse,
  type QuranSurahTiming,
} from '../src/quran/ayah-timing.ts'
import {
  navigationNeedsAdjacentTiming,
  resolveNavigationStep,
  resolveStartTarget,
  SerialCommandQueue,
} from '../src/quran/playback-controller.ts'

function timing(surah: number, starts: number[], count = starts.length): QuranSurahTiming {
  const payload = readTimingResponse({
    audio_file: {
      audio_url: `https://example.test/${surah}.mp3`,
      reciter_id: 7,
      chapter_id: surah,
      timestamps: starts.map((start, index) => ({
        verse_key: `${surah}:${index + 1}`,
        timestamp_from: start * 1000,
      })),
    },
  }, '7', surah)!
  assert.ok(payload)
  assert.equal(payload.ayahs.length, count)
  return buildSurahTiming(payload)
}

const surah2 = timing(2, [0, 10, 20, 30])
const surah3 = timing(3, [0, 12, 24])
const surah1 = timing(1, [0, 4, 8])

test('start target uses the exact real timestamp of the requested ayah', () => {
  assert.deepEqual(resolveStartTarget(surah2, 3), {
    type: 'exact',
    cursor: { surah: 2, ayah: 3 },
    startTime: 20,
  })
  assert.deepEqual(resolveStartTarget(surah2, null), {
    type: 'fromStart',
    cursor: { surah: 2, ayah: 1 },
    startTime: 0,
    fallback: false,
  })
})

test('start target refuses a missing ayah instead of inventing a position', () => {
  assert.deepEqual(resolveStartTarget(surah2, 99), {
    type: 'blocked',
    reason: 'لا توجد توقيتات دقيقة للآية المحددة',
  })
  assert.deepEqual(resolveStartTarget(surah2, 99, { allowFallbackStart: true }), {
    type: 'fromStart',
    cursor: { surah: 2, ayah: 1 },
    startTime: 0,
    fallback: true,
  })
})

test('start target rejects an empty timing payload', () => {
  assert.deepEqual(resolveStartTarget({ surah: 2, ayahs: [] }, 1), {
    type: 'blocked',
    reason: 'لا توجد توقيتات دقيقة لهذه التلاوة',
  })
})

test('adjacent timing is loaded only for a boundary step', () => {
  const base = { timing: surah2, direction: 1 as const }
  assert.equal(navigationNeedsAdjacentTiming({ ...base, cursor: { surah: 2, ayah: 1 } }), false)
  assert.equal(navigationNeedsAdjacentTiming({ ...base, cursor: { surah: 2, ayah: 2 } }), false)
  assert.equal(navigationNeedsAdjacentTiming({ ...base, cursor: { surah: 2, ayah: 4 } }), true)

  assert.equal(navigationNeedsAdjacentTiming({
    timing: surah2,
    direction: -1,
    cursor: { surah: 2, ayah: null },
  }), true)
})

test('serial command queue runs every rapid command exactly once, in order', async () => {
  const queue = new SerialCommandQueue()
  const seen: number[] = []
  const tasks = [1, 2, 3, 4].map((value) => queue.run(async () => {
    await Promise.resolve()
    seen.push(value)
    return value
  }))
  assert.equal(queue.pending, 4)
  assert.deepEqual(await Promise.all(tasks), [1, 2, 3, 4])
  assert.deepEqual(seen, [1, 2, 3, 4])
  assert.equal(queue.pending, 0)
})

test('a rejected command does not cancel later queued commands', async () => {
  const queue = new SerialCommandQueue()
  const seen: string[] = []
  const failed = queue.run(async () => { throw new Error('native seek failed') })
  const later = queue.run(async () => { seen.push('next') })
  await assert.rejects(failed, /native seek failed/)
  await later
  assert.deepEqual(seen, ['next'])
  assert.equal(queue.pending, 0)
})

test('rapid next steps resolve sequentially from the projected cursor', () => {
  const first = resolveNavigationStep({
    cursor: { surah: 2, ayah: 2 },
    timing: surah2,
    direction: 1,
    adjacentTiming: null,
    totalSurahs: 114,
  })
  assert.deepEqual(first, { type: 'seek', cursor: { surah: 2, ayah: 3 }, startTime: 20 })

  // A second queued command uses the cursor returned by the first one, so a
  // double tap really moves two ayahs instead of repeating the same seek.
  const second = resolveNavigationStep({
    cursor: first.type === 'seek' ? first.cursor : { surah: 2, ayah: 2 },
    timing: surah2,
    direction: 1,
    adjacentTiming: null,
    totalSurahs: 114,
  })
  assert.deepEqual(second, { type: 'seek', cursor: { surah: 2, ayah: 4 }, startTime: 30 })
})

test('next crosses into the next surah at its first real ayah', () => {
  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 2, ayah: 4 },
    timing: surah2,
    direction: 1,
    adjacentTiming: surah3,
    totalSurahs: 114,
  }), {
    type: 'source',
    cursor: { surah: 3, ayah: 1 },
    surah: 3,
    startAyah: 1,
  })
})

test('previous crosses into the previous surah at its last real ayah', () => {
  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 2, ayah: 1 },
    timing: surah2,
    direction: -1,
    adjacentTiming: surah1,
    totalSurahs: 114,
  }), {
    type: 'source',
    cursor: { surah: 1, ayah: 3 },
    surah: 1,
    startAyah: 3,
  })
})

test('a fresh surah cursor steps from its first real ayah, not from ayah zero', () => {
  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 3, ayah: null },
    timing: surah3,
    direction: 1,
    adjacentTiming: null,
    totalSurahs: 114,
  }), {
    type: 'seek',
    cursor: { surah: 3, ayah: 2 },
    startTime: 12,
  })

  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 3, ayah: null },
    timing: surah3,
    direction: -1,
    adjacentTiming: surah2,
    totalSurahs: 114,
  }), {
    type: 'source',
    cursor: { surah: 2, ayah: 4 },
    surah: 2,
    startAyah: 4,
  })
})

test('boundary crossings without real adjacent timing are blocked, not guessed', () => {
  for (const direction of [1, -1] as const) {
    assert.deepEqual(resolveNavigationStep({
      cursor: { surah: 2, ayah: direction > 0 ? 4 : 1 },
      timing: surah2,
      direction,
      adjacentTiming: null,
      totalSurahs: 114,
    }), {
      type: 'blocked',
      reason: direction > 0
        ? 'لا تتوفر توقيتات دقيقة للسورة التالية'
        : 'لا تتوفر توقيتات دقيقة للسورة السابقة',
    })
  }
})

test('navigation never leaves the Quran or uses a cursor outside timing data', () => {
  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 114, ayah: 6 },
    timing: timing(114, [0, 5, 10, 15, 20, 25]),
    direction: 1,
    adjacentTiming: null,
    totalSurahs: 114,
  }), { type: 'blocked', reason: 'هذه آخر سورة في القرآن' })

  assert.deepEqual(resolveNavigationStep({
    cursor: { surah: 2, ayah: 99 },
    timing: surah2,
    direction: 1,
    adjacentTiming: surah3,
    totalSurahs: 114,
  }), { type: 'blocked', reason: 'لا يمكن تحديد موضع التلاوة بدقة الآن' })
})
