import assert from 'node:assert/strict'
import test from 'node:test'

import {
  dailyHadithNumber,
  filterHadithsLocally,
  getHadith,
  gradeLabel,
  toHadith,
  type Hadith,
} from '../src/hadith/api.ts'

const hadiths: Hadith[] = [
  {
    id: 'bukhari-1',
    collection: 'bukhari',
    collectionName: 'صحيح البخاري',
    number: '1',
    arabic: 'إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ',
    english: 'Actions are judged by intentions',
    grade: 'Sahih',
  },
  {
    id: 'muslim-2',
    collection: 'muslim',
    collectionName: 'صحيح مسلم',
    number: '2',
    arabic: 'الرَّاحِمُونَ يَرْحَمُهُمُ الرَّحْمَنُ',
    english: 'The merciful will be shown mercy',
    grade: 'Sahih',
  },
]

test('gradeLabel translates common source grades', () => {
  assert.equal(gradeLabel('Sahih'), 'صحيح')
  assert.equal(gradeLabel('Hasan'), 'حسن')
  assert.equal(gradeLabel("Da'if"), 'ضعيف')
  assert.equal(gradeLabel('Hasan/Sahih'), 'حسن/صحيح')
  assert.equal(gradeLabel(null), null)
})

test('local Arabic search ignores diacritics and matches source text', () => {
  assert.deepEqual(filterHadithsLocally(hadiths, 'الأعمال بالنيات'), [hadiths[0]])
  assert.deepEqual(filterHadithsLocally(hadiths, 'الراحمون'), [hadiths[1]])
  assert.deepEqual(filterHadithsLocally(hadiths, 'intentions'), [hadiths[0]])
  assert.equal(filterHadithsLocally(hadiths, '').length, 2)
})

test('dailyHadithNumber is stable within a day and stays in range', () => {
  const morning = new Date(2026, 0, 1, 8, 0, 0)
  const evening = new Date(2026, 0, 1, 23, 30, 0)
  const nextDay = new Date(2026, 0, 2, 8, 0, 0)
  assert.equal(dailyHadithNumber(morning), dailyHadithNumber(evening))
  assert.notEqual(dailyHadithNumber(morning), dailyHadithNumber(nextDay))
  assert.ok(dailyHadithNumber(morning) >= 1 && dailyHadithNumber(morning) <= 7580)
})

test('toHadith keeps decimal hadith numbers and normalizes missing fields', () => {
  const hadith = toHadith({
    id: 'tirmidhi-2787.2',
    collection: 'tirmidhi',
    hadithnumber: '2787.2',
    arabic: 'نص الحديث',
  })
  assert.equal(hadith.number, '2787.2')
  assert.equal(hadith.collectionName, 'tirmidhi')
  assert.equal(hadith.english, null)
  assert.equal(hadith.grade, null)
})

test('getHadith parses the UmmahAPI envelope', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (input: unknown) => {
    assert.match(String(input), /\/bukhari\/424242$/)
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: 'bukhari-424242',
          collection: 'bukhari',
          collection_name: 'Sahih al-Bukhari',
          hadithnumber: 424242,
          arabic: 'حديث تجريبي',
          english: 'Test hadith',
          grade: 'Sahih',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    const hadith = await getHadith('bukhari', '424242')
    assert.equal(hadith.id, 'bukhari-424242')
    assert.equal(hadith.number, '424242')
    assert.equal(hadith.arabic, 'حديث تجريبي')
    assert.equal(hadith.grade, 'Sahih')
  } finally {
    globalThis.fetch = originalFetch
  }
})
