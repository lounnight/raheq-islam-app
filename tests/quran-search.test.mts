import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildNormalizedVerseIndex,
  normalizeSearchText,
  searchQuran,
} from '../src/quran/quran-search.ts'
import type {
  HizbMeta,
  JuzMeta,
  NotesMap,
  PageDataMeta,
  QuranVerseText,
  SurahMeta,
} from '../src/quran/types.ts'

const surahs: SurahMeta[] = [
  {
    number: 1,
    name: 'الفاتحة',
    englishName: 'Al-Faatiha',
    englishNameTranslation: 'The Opening',
    numberOfAyahs: 7,
    revelationType: 'Meccan',
  },
  {
    number: 2,
    name: 'البقرة',
    englishName: 'Al-Baqara',
    englishNameTranslation: 'The Cow',
    numberOfAyahs: 286,
    revelationType: 'Medinan',
  },
]

const juz: JuzMeta[] = [
  { id: 1, surahs: [1, 2], verses: { '1': [1, 7], '2': [1, 141] } },
  { id: 2, surahs: [2], verses: { '2': [142, 286] } },
]

const hizbs: HizbMeta[] = [
  { hizb: 1, quarter: 1, surah: 1, ayah: 1 },
  { hizb: 1, quarter: 2, surah: 2, ayah: 7 },
  { hizb: 2, quarter: 1, surah: 2, ayah: 142 },
]

const pageData: PageDataMeta[] = [
  { surah: 1, start: 1, end: 7 },
  { surah: 2, start: 1, end: 141 },
  { surah: 2, start: 142, end: 286 },
]

const verses: QuranVerseText[] = [
  { surah_number: 1, verse_number: 1, content: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
  { surah_number: 2, verse_number: 7, content: 'خَتَمَ ٱللَّهُ عَلَىٰ قُلُوبِهِمْ' },
  { surah_number: 2, verse_number: 142, content: 'سَيَقُولُ ٱلسُّفَهَاءُ' },
]

const notes: NotesMap = { '2:142': 'تفسير مهم للمراجعة' }

function search(query: string, overrides: Partial<Parameters<typeof searchQuran>[0]> = {}) {
  return searchQuran({
    query,
    surahs,
    juz,
    hizbs,
    pageData,
    surahPageMap: new Map([[1, 1], [2, 2]]),
    juzPageMap: new Map([[1, 1], [2, 3]]),
    index: buildNormalizedVerseIndex(verses),
    notes,
    ...overrides,
  })
}

test('normalizeSearchText folds diacritics and Arabic-Indic digits', () => {
  assert.equal(normalizeSearchText('ٱلْبَقَرَة'), 'البقره')
  assert.equal(normalizeSearchText('٢١'), '21')
})

test('an empty query returns no results in any section', () => {
  assert.deepEqual(search('  '), { surahs: [], juz: [], hizbs: [], verses: [] })
})

test('surah search accepts names, labels and Arabic-Indic numbers', () => {
  assert.deepEqual(search('البقره').surahs.map((r) => r.surah.number), [2])
  assert.deepEqual(search('سورة الفاتحة').surahs.map((r) => r.surah.number), [1])
  assert.deepEqual(search('٢').surahs.map((r) => r.surah.number), [2])
  assert.equal(search('البقرة').surahs[0]?.page, 2)
})

test('juz search matches its number and the surahs it contains', () => {
  assert.deepEqual(search('الجزء 2').juz.map((r) => r.juz.id), [2])
  assert.deepEqual(search('الفاتحة').juz.map((r) => r.juz.id), [1])
  assert.equal(search('٢').juz[0]?.page, 3)
})

test('hizb search matches hizb, quarter and surah with exact pages', () => {
  const results = search('الحزب 1').hizbs
  assert.deepEqual(results.map((r) => `${r.hizb.hizb}-${r.hizb.quarter}`), ['1-1', '1-2'])
  assert.deepEqual(results.map((r) => r.page), [1, 2])
  assert.deepEqual(search('الربع 1').hizbs.map((r) => r.hizb.hizb), [1, 2])
  assert.deepEqual(search('البقرة').hizbs.map((r) => r.hizb.ayah), [7, 142])
})

test('verse search covers text and note content without duplicates', () => {
  const results = search('قلوبهم')
  assert.deepEqual(results.verses.map((r) => `${r.verse.surah_number}:${r.verse.verse_number}`), ['2:7'])
  assert.equal(results.verses[0]?.page, 2)

  const byNote = search('مراجعة')
  assert.deepEqual(byNote.verses.map((r) => `${r.verse.surah_number}:${r.verse.verse_number}`), ['2:142'])

  const bySurahName = search('البقرة')
  assert.deepEqual(bySurahName.surahs.map((r) => r.surah.number), [2])
  assert.equal(bySurahName.verses.length, 0)
})
