import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import { gzipSync } from 'fflate'
import { buildTafsirEntryMap } from '../src/quran/tafsir-model.ts'
import { describeError, parseTafsirEntries, verifyCompressedChunk } from '../src/quran/tafsir-verify.ts'

const json = JSON.stringify([
  { sura: 1, aya: 1, text: '<p>أول الآيتين</p>' },
  { sura: 1, aya: 2, tafsir: 'الثانية' },
])
const compressed = gzipSync(new TextEncoder().encode(json))
const sha256 = createHash('sha256').update(compressed).digest('hex')
const part = {
  file: 'part-001.json.gz',
  index: 1,
  count: 2,
  startSurah: 1,
  startAya: 1,
  endSurah: 1,
  endAya: 2,
  startKey: 1_000_001,
  endKey: 1_000_002,
  size: json.length,
  compressedSize: compressed.length,
  sha256,
}

test('verifyCompressedChunk accepts a real gzip chunk with the manifest digest', () => {
  const result = verifyCompressedChunk(compressed, part, sha256, buildTafsirEntryMap)
  assert.equal(result.json, json)
  assert.equal(result.entries.size, 2)
  assert.equal(result.entries.get('1:1')?.text, 'أول الآيتين')
})

test('verifyCompressedChunk rejects a tampered digest and truncated bytes', () => {
  assert.throws(
    () => verifyCompressedChunk(compressed, part, '0'.repeat(64), buildTafsirEntryMap),
    /بصمة الملف غير مطابقة/,
  )
  assert.throws(
    () => verifyCompressedChunk(compressed.subarray(0, compressed.length - 4), part, sha256, buildTafsirEntryMap),
    /حجم الملف غير مطابق/,
  )
  assert.throws(
    () => verifyCompressedChunk(new Uint8Array([1, 2, 3]), { ...part, compressedSize: 0, sha256: '' }, undefined, buildTafsirEntryMap),
    /تعذّر فك ضغط الملف/,
  )
})

test('parseTafsirEntries rejects empty or malformed files', () => {
  assert.throws(() => parseTafsirEntries('[]', 'book', buildTafsirEntryMap), /فارغ أو تالف/)
  assert.throws(() => parseTafsirEntries('{', 'book', buildTafsirEntryMap), /JSON غير صالح/)
})

test('describeError keeps native error codes visible instead of hiding FileError', () => {
  assert.equal(describeError(new Error('no such file')), 'no such file')
  const coded = Object.assign(new Error('ENOENT'), { code: 'FileError' })
  assert.equal(describeError(coded), 'FileError: ENOENT')
})
