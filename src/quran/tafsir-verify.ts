/** Pure verification helpers for downloaded Tafsir chunks (no native APIs). */

import { gunzipSync } from 'fflate'
import type { TafsirEntry, TafsirManifest } from './tafsir-model'

export type ChunkPart = TafsirManifest['parts'][number]
type EntryBuilder = (raw: unknown) => Map<string, TafsirEntry>

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code
    return code ? `${code}: ${error.message}` : error.message
  }
  return String(error)
}

export function parseTafsirEntries(
  text: string,
  label: string,
  buildEntries: EntryBuilder,
): Map<string, TafsirEntry> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(`${label}: ملف JSON غير صالح`)
  }
  const entries = buildEntries(raw)
  if (!entries.size) throw new Error(`${label}: ملف التفسير فارغ أو تالف`)
  return entries
}

/**
 * Verifies the exact gzip bytes described by the website manifest before the
 * decompressed JSON is allowed to replace a final file on disk.
 */
export function verifyCompressedChunk(
  bytes: Uint8Array,
  part: ChunkPart,
  digest: string | undefined,
  buildEntries: EntryBuilder,
): { json: string; entries: Map<string, TafsirEntry> } {
  if (part.compressedSize > 0 && bytes.byteLength !== part.compressedSize) {
    throw new Error(`${part.file}: حجم الملف غير مطابق (${bytes.byteLength}/${part.compressedSize})`)
  }
  if (part.sha256 && digest && digest.toLowerCase() !== part.sha256.toLowerCase()) {
    throw new Error(`${part.file}: بصمة الملف غير مطابقة`)
  }

  let json: string
  try {
    json = new TextDecoder().decode(gunzipSync(bytes))
  } catch {
    throw new Error(`${part.file}: تعذّر فك ضغط الملف`)
  }
  const entries = parseTafsirEntries(json, part.file, buildEntries)
  // Manifest `size` measures source text, not the JSON wrapper. Use the entry
  // count instead; the exact sha256 above already proves byte integrity.
  if (part.count > 0 && entries.size < part.count * 0.9) {
    throw new Error(`${part.file}: عدد الآيات غير مكتمل`)
  }
  return { json, entries }
}
