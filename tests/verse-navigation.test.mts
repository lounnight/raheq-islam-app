import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildVerseCounts,
  nextVerseOf,
  previousVerseOf,
  TOTAL_SURAHS,
  type VerseCounts,
} from '../src/quran/verse-navigation.ts'

const counts: VerseCounts = buildVerseCounts([
  { number: 1, numberOfAyahs: 7 },
  { number: 2, numberOfAyahs: 286 },
  { number: 114, numberOfAyahs: 6 },
])

test('buildVerseCounts ignores surahs outside the Quran or without verse counts', () => {
  const c = buildVerseCounts([
    { number: 0, numberOfAyahs: 5 },
    { number: 115, numberOfAyahs: 5 },
    { number: 1, numberOfAyahs: 7 },
    { number: 2, numberOfAyahs: 0 },
  ])
  assert.equal(c.get(0), undefined)
  assert.equal(c.get(115), undefined)
  assert.equal(c.get(2), undefined)
  assert.equal(c.get(1), 7)
})

test('nextVerseOf moves to the next verse inside the same surah', () => {
  assert.deepEqual(nextVerseOf(2, 5, counts), { surah: 2, verse: 6 })
})

test('nextVerseOf crosses into the next surah at the end of a surah', () => {
  assert.deepEqual(nextVerseOf(1, 7, counts), { surah: 2, verse: 1 })
  assert.deepEqual(nextVerseOf(2, 286, counts), { surah: 114, verse: 1 })
})

test('nextVerseOf returns null at the last verse of the Quran', () => {
  assert.deepEqual(nextVerseOf(TOTAL_SURAHS, 6, counts), null)
})

test('previousVerseOf moves to the previous verse inside the same surah', () => {
  assert.deepEqual(previousVerseOf(2, 6, counts), { surah: 2, verse: 5 })
})

test('previousVerseOf crosses into the previous surah at the start of a surah', () => {
  assert.deepEqual(previousVerseOf(2, 1, counts), { surah: 1, verse: 7 })
  assert.deepEqual(previousVerseOf(114, 1, counts), { surah: 2, verse: 286 })
})

test('previousVerseOf returns null at the first verse of the Quran', () => {
  assert.deepEqual(previousVerseOf(1, 1, counts), null)
})

test('verse navigation returns null for unknown surahs or out-of-range verses', () => {
  assert.equal(nextVerseOf(1, 8, counts), null) // verse beyond this surah's length
  assert.equal(nextVerseOf(3, 1, counts), null) // surah has no verse counts
  assert.equal(previousVerseOf(3, 1, counts), null)
  assert.equal(previousVerseOf(1, 0, counts), null)
  assert.equal(nextVerseOf(114, 7, counts), null)
})