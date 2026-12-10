import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildTafsirEntryMap,
  CHUNKED_TAFSIR_IDS,
  DEFAULT_TAFSIR_ID,
  findTafsirPart,
  isChunkedTafsir,
  isTafsirManifest,
  stripTafsirHtml,
  tafsirChunkFallbackUrl,
  tafsirChunkUrl,
  tafsirDownloadUrls,
  tafsirFileFallbackUrl,
  tafsirFileUrl,
  tafsirGlobalKey,
  tafsirManifestFallbackUrl,
  tafsirManifestUrl,
  TAFSIR_SOURCES,
} from '../src/quran/tafsir-model.ts'

test('catalog exposes exactly the eight website Tafsir books', () => {
  assert.equal(TAFSIR_SOURCES.length, 8)
  assert.deepEqual(TAFSIR_SOURCES.map((source) => source.id), [
    'ar_muyassar', 'sa3dy', 'katheer', 'baghawy',
    'qortoby', 'tabary', 'waseet', 'tanweer',
  ])
  assert.equal(DEFAULT_TAFSIR_ID, 'ar_muyassar')
})

test('URLs match the raheq-data source exactly', () => {
  assert.equal(
    tafsirFileUrl('ar_muyassar'),
    'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/quran/tafsser/ar_muyassar.json',
  )
  assert.equal(
    tafsirManifestUrl('qortoby'),
    'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/quran/tafsser/chunks/qortoby/manifest.json',
  )
  assert.equal(
    tafsirChunkUrl('qortoby', 'part-001.json.gz'),
    'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/quran/tafsser/chunks/qortoby/part-001.json.gz',
  )
})

test('every download URL has a raw GitHub fallback for HTTP 403', () => {
  assert.equal(
    tafsirManifestFallbackUrl('qortoby'),
    'https://raw.githubusercontent.com/lounnight/raheq-data/main/database/quran/tafsser/chunks/qortoby/manifest.json',
  )
  assert.equal(
    tafsirChunkFallbackUrl('tabary', 'part-005.json.gz'),
    'https://raw.githubusercontent.com/lounnight/raheq-data/main/database/quran/tafsser/chunks/tabary/part-005.json.gz',
  )
  assert.equal(
    tafsirFileFallbackUrl('ar_muyassar'),
    'https://raw.githubusercontent.com/lounnight/raheq-data/main/database/quran/tafsser/ar_muyassar.json',
  )
  assert.deepEqual(tafsirDownloadUrls('qortoby', 'part-001.json.gz'), [
    tafsirChunkUrl('qortoby', 'part-001.json.gz'),
    tafsirChunkFallbackUrl('qortoby', 'part-001.json.gz'),
  ])
  assert.deepEqual(tafsirDownloadUrls('tabary'), [
    tafsirManifestUrl('tabary'),
    tafsirManifestFallbackUrl('tabary'),
  ])
})

test('chunked sources never expose the oversized single-file URL', () => {
  for (const id of CHUNKED_TAFSIR_IDS) {
    assert.equal(TAFSIR_SOURCES.find((source) => source.id === id)?.url, tafsirManifestUrl(id))
  }
})

test('only the three chunked books use manifest downloads', () => {
  assert.deepEqual([...CHUNKED_TAFSIR_IDS], ['qortoby', 'tabary', 'tanweer'])
  assert.equal(isChunkedTafsir('qortoby'), true)
  assert.equal(isChunkedTafsir('sa3dy'), false)
})

const manifest = {
  id: 'qortoby',
  version: 1,
  format: 'json-array',
  compression: 'gzip',
  source: '../qortoby.json',
  count: 2,
  originalSize: 200,
  sha256: 'x',
  parts: [
    { file: 'a.gz', index: 1, count: 1, startSurah: 1, startAya: 1, endSurah: 1, endAya: 5, startKey: 1000001, endKey: 1000005, size: 100, compressedSize: 50, sha256: 'a' },
    { file: 'b.gz', index: 2, count: 1, startSurah: 1, startAya: 6, endSurah: 2, endAya: 1, startKey: 1000006, endKey: 2000001, size: 100, compressedSize: 50, sha256: 'b' },
  ],
}

test('manifest validation accepts the website shape and rejects malformed parts', () => {
  assert.equal(isTafsirManifest(manifest), true)
  assert.equal(isTafsirManifest({ ...manifest, parts: [{ file: 'a.gz' }] }), false)
  assert.equal(isTafsirManifest(null), false)
})

test('findTafsirPart maps surah:aya through the exact global key range', () => {
  assert.equal(tafsirGlobalKey(1, 5), 1_000_005)
  assert.equal(findTafsirPart(manifest, 1, 1)?.file, 'a.gz')
  assert.equal(findTafsirPart(manifest, 1, 5)?.file, 'a.gz')
  assert.equal(findTafsirPart(manifest, 1, 6)?.file, 'b.gz')
  assert.equal(findTafsirPart(manifest, 2, 1)?.file, 'b.gz')
})

test('stripTafsirHtml removes markup and decodes common entities', () => {
  assert.equal(
    stripTafsirHtml('<div>الحمد&nbsp;لله &amp; سبحانه</div><script>bad()</script>'),
    'الحمد لله & سبحانه',
  )
})

test('buildTafsirEntryMap normalizes all upstream key variants', () => {
  const map = buildTafsirEntryMap([
    { sura: 1, aya: 1, text: '<p>أول الآيتين</p>' },
    { sura_number: 1, verse_number: 2, tafsir: 'الثانية' },
    { surah_number: 2, aya: 1, content: 'الثالثة' },
    { sura: 2, aya: 2, text: '' },
  ])
  assert.equal(map.size, 3)
  assert.equal(map.get('1:1')?.text, 'أول الآيتين')
  assert.equal(map.get('1:2')?.text, 'الثانية')
  assert.equal(map.get('2:1')?.text, 'الثالثة')
  assert.equal(map.has('2:2'), false)
})
