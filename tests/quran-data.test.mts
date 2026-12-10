import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildNormalizedVerseIndex,
  normalizeArabic,
  pageForVerse,
  searchVerses,
} from '../src/quran/data.ts'

const pageData = [
  { surah: 1, start: 1, end: 7 },
  { surah: 2, start: 1, end: 5 },
  { surah: 2, start: 6, end: 20 },
  { surah: 2, start: 21, end: 141 },
]

const verses = [
  { surah_number: 1, verse_number: 1, content: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
  { surah_number: 2, verse_number: 6, content: 'إِنَّ ٱلَّذِينَ كَفَرُوا' },
  { surah_number: 2, verse_number: 7, content: 'خَتَمَ ٱللَّهُ عَلَىٰ قُلُوبِهِمْ' },
]

test('pageForVerse uses the exact surah/verse range', () => {
  assert.equal(pageForVerse(1, 1, pageData), 1)
  assert.equal(pageForVerse(2, 5, pageData), 2)
  assert.equal(pageForVerse(2, 6, pageData), 3)
  assert.equal(pageForVerse(2, 21, pageData), 4)
  assert.equal(pageForVerse(99, 1, pageData), 1)
})

test('hizb navigation resolves to the page containing its ayah, not the surah start', () => {
  const hizbAyah = 7
  const page = pageForVerse(2, hizbAyah, pageData)
  assert.equal(page, 3)
  assert.notEqual(page, pageForVerse(2, 1, pageData))
})

test('normalized search is computed once and matches without diacritics', () => {
  const index = buildNormalizedVerseIndex(verses)
  assert.equal(normalizeArabic(verses[0]!.content), 'بسم الله الرحمن الرحيم')
  assert.deepEqual(searchVerses(index, 'بسم الله'), [verses[0]])
  assert.deepEqual(searchVerses(index, 'قلوبهم'), [verses[2]])
  assert.deepEqual(searchVerses(index, ''), [])
  assert.deepEqual(searchVerses(index, 'لا يوجد'), [])
})
