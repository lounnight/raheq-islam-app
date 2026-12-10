/**
 * Offline Tafsir downloads.
 *
 * Downloads only the books the user selects, stores them as real files under
 * the app's Documents directory (never in AsyncStorage), and reads the exact
 * `surah:aya` entry from local storage. Chunked books use the same gzip manifest
 * the website uses, decompressed locally with fflate.
 */

import { Directory, File, Paths } from 'expo-file-system'
import { useSyncExternalStore } from 'react'
import { DownloadCancelledError, downloads } from './download-task'
import { describeError, parseTafsirEntries, verifyCompressedChunk } from './tafsir-verify'
import {
  buildTafsirEntryMap,
  findTafsirPart,
  isChunkedTafsir,
  isTafsirManifest,
  tafsirChunkFallbackUrl,
  tafsirChunkUrl,
  tafsirFileFallbackUrl,
  tafsirFileUrl,
  tafsirManifestFallbackUrl,
  tafsirManifestUrl,
  type TafsirEntry,
  type TafsirManifest,
} from './tafsir-model'
import { getJson, QURAN_STORAGE_KEYS, setJson } from './storage'

export type TafsirDownloadStatus = {
  id: string
  status: 'idle' | 'downloading' | 'paused' | 'ready' | 'error'
  bytesWritten: number
  bytesTotal: number
  partsDone: number
  partsTotal: number
  sizeOnDisk: number
  error?: string
  updatedAt: number
}

export type TafsirDownloadMap = Record<string, TafsirDownloadStatus>

const TAFSIR_DIR = new Directory(Paths.document, 'raheq', 'tafsser')
const DOWNLOAD_KEY = QURAN_STORAGE_KEYS.tafsirDownloads

let states: TafsirDownloadMap = {}
const listeners = new Set<() => void>()
const entryCache = new Map<string, Map<string, TafsirEntry>>()
const suppressedUpdates = new Set<string>()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function snapshot(): TafsirDownloadMap {
  return states
}

export function useTafsirDownloads(): TafsirDownloadMap {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

function update(id: string, patch: Partial<TafsirDownloadStatus>): TafsirDownloadStatus {
  if (suppressedUpdates.has(id)) {
    return states[id] ?? {
      id,
      status: 'idle',
      bytesWritten: 0,
      bytesTotal: 0,
      partsDone: 0,
      partsTotal: 0,
      sizeOnDisk: 0,
      updatedAt: Date.now(),
    }
  }
  const previous: TafsirDownloadStatus = states[id] ?? {
    id,
    status: 'idle',
    bytesWritten: 0,
    bytesTotal: 0,
    partsDone: 0,
    partsTotal: 0,
    sizeOnDisk: 0,
    updatedAt: Date.now(),
  }
  const next = { ...previous, ...patch, id, updatedAt: Date.now() }
  states = { ...states, [id]: next }
  emit()
  void setJson(DOWNLOAD_KEY, states)
  return next
}

/* ------------------------------------------------------------------ file layout */

/**
 * Chunked books live in `tafsser/<bookId>/`. That directory used to be missing,
 * which made every `manifest.json` write and every `.part` download fail with a
 * native FileError. Create it explicitly before touching any file inside it.
 */
function bookDir(id: string): Directory {
  return new Directory(TAFSIR_DIR, id)
}

function ensureRootDir(): void {
  TAFSIR_DIR.create({ intermediates: true, idempotent: true })
}

function ensureBookDir(id: string): void {
  ensureRootDir()
  bookDir(id).create({ intermediates: true, idempotent: true })
}

export function bookFile(id: string): File {
  return new File(TAFSIR_DIR, `${id}.json`)
}

export function chunkManifestFile(id: string): File {
  return new File(bookDir(id), 'manifest.json')
}

export function chunkPartFile(id: string, file: string): File {
  const name = file.endsWith('.gz') ? file.slice(0, -3) : file
  return new File(bookDir(id), name.endsWith('.json') ? name : `${name}.json`)
}

function chunkTempFile(id: string, file: string): File {
  return new File(bookDir(id), `${chunkPartFile(id, file).name}.part`)
}

function bookTempFile(id: string): File {
  return new File(TAFSIR_DIR, `${id}.json.part`)
}

/** Verified JSON is staged next to its destination, then moved into place. */
function stagedFile(target: File): File {
  return new File(target.parentDirectory, `${target.name}.tmp`)
}

function safeDelete(file: File): void {
  try {
    if (file.exists) file.delete()
  } catch {
    // Best-effort cleanup must never hide the original download error.
  }
}

function removeStaged(target: File): void {
  safeDelete(stagedFile(target))
}

function isCancelled(error: unknown): boolean {
  return error instanceof DownloadCancelledError
    || (error instanceof Error && error.message === 'cancelled')
}

/** Load persisted download state and correct it against files actually on disk. */
export async function initializeTafsirDownloads(): Promise<void> {
  states = await getJson<TafsirDownloadMap>(DOWNLOAD_KEY, {})
  ensureRootDir()

  await Promise.all(
    Object.keys(states).map(async (id) => {
      const state = states[id]
      if (state.status === 'ready' && !(await isTafsirReady(id))) {
        update(id, { status: 'error', error: 'الملفات المحلية غير مكتملة' })
      } else if (state.status === 'downloading' || state.status === 'paused') {
        // A previous process died mid-download; the partial files are discarded
        // on the next explicit retry rather than trusted as a complete book.
        update(id, { status: 'error', error: 'انقطع التحميل، أعد المحاولة' })
      }
    }),
  )
  emit()
}

export async function isTafsirReady(id: string): Promise<boolean> {
  const state = states[id]
  if (!state || state.status !== 'ready') return false
  try {
    if (isChunkedTafsir(id)) {
      const manifestFile = chunkManifestFile(id)
      if (!manifestFile.exists) return false
      const manifest = JSON.parse(await manifestFile.text()) as TafsirManifest
      if (!isTafsirManifest(manifest) || !manifest.parts.length) return false
      for (const part of manifest.parts) {
        if (!(await isChunkPartReady(chunkPartFile(id, part.file), part))) return false
      }
      return true
    }
    const file = bookFile(id)
    return file.exists && file.size > 1000
  } catch {
    return false
  }
}

async function isChunkPartReady(file: File, part: TafsirManifest['parts'][number]): Promise<boolean> {
  if (!file.exists || file.size < 1000) return false
  try {
    const entries = buildTafsirEntryMap(JSON.parse(await file.text()))
    return part.count > 0 ? entries.size >= part.count * 0.9 : entries.size > 0
  } catch {
    return false
  }
}

export function getTafsirState(id: string): TafsirDownloadStatus | undefined {
  return states[id]
}

/* ------------------------------------------------------------------ verification */

/** Write verified content atomically: stage it, then replace the final file. */
async function storeJson(target: File, json: string): Promise<void> {
  try {
    target.parentDirectory.create({ intermediates: true, idempotent: true })
    removeStaged(target)
    const staged = stagedFile(target)
    await staged.write(json)
    if (!staged.exists || staged.size === 0) {
      throw new Error('الملف المؤقت فارغ بعد الحفظ')
    }
    await staged.move(target, { overwrite: true })
  } catch (error) {
    removeStaged(target)
    throw new Error(`فشل حفظ التفسير المحلّي: ${describeError(error)}`)
  }
  if (!target.exists || target.size === 0) {
    throw new Error('فشل حفظ التفسير المحلّي: الملف النهائي غير موجود')
  }
}

/* ------------------------------------------------------------------ download flows */

async function loadManifest(id: string): Promise<TafsirManifest> {
  ensureBookDir(id)
  const manifestFile = chunkManifestFile(id)
  if (!manifestFile.exists) {
    const urls = [tafsirManifestUrl(id), tafsirManifestFallbackUrl(id)]
    const failures: string[] = []
    let raw: Response | undefined
    for (const url of urls) {
      try {
        const response = await fetch(url)
        if (response.ok) {
          raw = response
          break
        }
        failures.push(`HTTP ${response.status}`)
      } catch (error) {
        failures.push(describeError(error))
      }
    }
    if (!raw) throw new Error(`تعذّر جلب فهرس التفسير: ${failures.join(' / ')}`)
    let text: string
    try {
      text = await raw.text()
    } catch (error) {
      throw new Error(`تعذّر قراءة فهرس التفسير: ${describeError(error)}`)
    }
    let manifest: unknown
    try {
      manifest = JSON.parse(text)
    } catch {
      throw new Error('فهرس التفسير غير صالح')
    }
    if (!isTafsirManifest(manifest)) throw new Error('فهرس التفسير غير صالح')
    if (manifest.compression !== 'gzip') throw new Error('صيغة ضغط التفسير غير مدعومة')
    safeDelete(manifestFile)
    await manifestFile.write(JSON.stringify(manifest))
  }

  let text: string
  try {
    text = await manifestFile.text()
  } catch (error) {
    throw new Error(`تعذّر قراءة فهرس التفسير المحلّي: ${describeError(error)}`)
  }
  let manifest: unknown
  try {
    manifest = JSON.parse(text)
  } catch {
    throw new Error('فهرس التفسير المحلّي غير صالح')
  }
  if (!isTafsirManifest(manifest) || manifest.compression !== 'gzip') {
    throw new Error('فهرس التفسير المحلّي غير صالح')
  }
  return manifest
}

async function downloadChunkedTafsir(id: string, manifest: TafsirManifest): Promise<void> {
  const partSize = (part: TafsirManifest['parts'][number]) =>
    Number.isFinite(part.compressedSize) ? part.compressedSize : 0
  const totalCompressed = manifest.parts.reduce((sum, part) => sum + partSize(part), 0)
  let completedBytes = 0
  let done = 0
  update(id, { partsTotal: manifest.parts.length, bytesTotal: totalCompressed, bytesWritten: 0 })

  for (const part of manifest.parts) {
    ensureBookDir(id)
    const target = chunkPartFile(id, part.file)
    if (await isChunkPartReady(target, part)) {
      completedBytes += partSize(part)
      done += 1
      update(id, { partsDone: done, partsTotal: manifest.parts.length, bytesWritten: completedBytes })
      continue
    }

    const temp = chunkTempFile(id, part.file)
    safeDelete(temp)
    removeStaged(target)
    try {
      await downloads.run(
        keyForPart(id, part.file),
        tafsirChunkUrl(id, part.file),
        temp,
        (written, total) => {
          const bytesTotal = totalCompressed || (total > 0 ? total : 0)
          update(id, {
            bytesWritten: completedBytes + written,
            bytesTotal,
          })
        },
        tafsirChunkFallbackUrl(id, part.file),
      )
      if (!temp.exists) throw new Error('لم يتم إنشاء الملف المؤقت بعد التحميل')

      let digest: string | undefined
      if (part.sha256) {
        try {
          digest = (await temp.digest('SHA-256')).toLowerCase()
        } catch (error) {
          throw new Error(`${part.file}: تعذّر حساب بصمة الملف (${describeError(error)})`)
        }
      }
      const { json, entries } = verifyCompressedChunk(
        new Uint8Array(await temp.bytes()),
        part,
        digest,
        buildTafsirEntryMap,
      )
      await storeJson(target, json)
      safeDelete(temp)
      entryCache.set(`${id}:${target.name}`, entries)
      completedBytes += partSize(part)
      done += 1
      update(id, {
        partsDone: done,
        partsTotal: manifest.parts.length,
        bytesWritten: completedBytes,
      })
    } catch (error) {
      safeDelete(temp)
      removeStaged(target)
      if (isCancelled(error)) throw error
      throw new Error(`فشل تحميل الجزء ${part.file}: ${describeError(error)}`)
    }
  }
}

function keyForPart(id: string, file: string): string {
  return `tafsir:${id}:${file}`
}

async function downloadSingleTafsir(id: string): Promise<void> {
  const target = bookFile(id)
  ensureRootDir()
  const temp = bookTempFile(id)
  safeDelete(temp)
  removeStaged(target)
  try {
    await downloads.run(
      `tafsir:${id}`,
      tafsirFileUrl(id),
      temp,
      (written, total) => {
        const bytesTotal = total > 0 ? total : 0
        update(id, { bytesWritten: written, bytesTotal })
      },
      tafsirFileFallbackUrl(id),
    )
    if (!temp.exists) throw new Error('لم يتم إنشاء الملف المؤقت بعد التحميل')

    let text: string
    try {
      text = await temp.text()
    } catch (error) {
      throw new Error(`تعذّر قراءة الملف الذي تم تحميله: ${describeError(error)}`)
    }
    const entries = parseTafsirEntries(text, id, buildTafsirEntryMap)
    await storeJson(target, text)
    safeDelete(temp)
    entryCache.set(id, entries)
  } catch (error) {
    safeDelete(temp)
    removeStaged(target)
    if (isCancelled(error)) throw error
    throw new Error(`فشل تحميل التفسير: ${describeError(error)}`)
  }
}

async function sizeOnDisk(id: string): Promise<number> {
  try {
    if (isChunkedTafsir(id)) {
      const manifestFile = chunkManifestFile(id)
      if (!manifestFile.exists) return 0
      const manifest = JSON.parse(await manifestFile.text()) as TafsirManifest
      if (!isTafsirManifest(manifest)) return 0
      return manifest.parts.reduce((sum, part) => sum + chunkPartFile(id, part.file).size, 0)
    }
    return bookFile(id).size
  } catch {
    return 0
  }
}

export async function downloadTafsir(id: string): Promise<void> {
  suppressedUpdates.delete(id)
  if (states[id]?.status === 'downloading') return
  if (await isTafsirReady(id)) {
    update(id, { status: 'ready', error: undefined })
    return
  }

  update(id, {
    status: 'downloading',
    error: undefined,
    bytesWritten: 0,
    bytesTotal: 0,
    partsDone: 0,
    partsTotal: 0,
  })

  try {
    if (isChunkedTafsir(id)) {
      ensureBookDir(id)
      const manifest = await loadManifest(id)
      await downloadChunkedTafsir(id, manifest)
    } else {
      ensureRootDir()
      await downloadSingleTafsir(id)
    }
    const bytes = await sizeOnDisk(id)
    update(id, {
      status: 'ready',
      partsDone: states[id]?.partsTotal ?? 1,
      partsTotal: states[id]?.partsTotal ?? 1,
      sizeOnDisk: bytes,
      bytesWritten: bytes,
      bytesTotal: bytes || states[id]?.bytesTotal || 0,
      error: undefined,
    })
  } catch (error) {
    if (isCancelled(error)) {
      update(id, { status: 'idle', bytesWritten: 0, bytesTotal: 0, error: undefined })
      return
    }
    const message = describeError(error)
    update(id, { status: 'error', error: message })
    throw error
  }
}

export function pauseTafsirDownload(id: string): void {
  downloads.pause(`tafsir:${id}`)
  downloads.pausePrefix(`${keyForPart(id, '')}`)
  if (states[id]?.status === 'downloading') update(id, { status: 'paused' })
}

export function resumeTafsirDownload(id: string): void {
  downloads.resume(`tafsir:${id}`)
  downloads.resumePrefix(`${keyForPart(id, '')}`)
  update(id, { status: 'downloading' })
}

export function cancelTafsirDownload(id: string): void {
  downloads.cancel(`tafsir:${id}`)
  downloads.cancelPrefix(`${keyForPart(id, '')}`)
  safeDelete(bookTempFile(id))
  safeDelete(stagedFile(bookFile(id)))
  void removeChunkTempFiles(id)
  update(id, { status: 'idle', bytesWritten: 0, bytesTotal: 0, error: undefined })
}

async function removeChunkTempFiles(id: string): Promise<void> {
  try {
    const manifestFile = chunkManifestFile(id)
    if (!manifestFile.exists) return
    const manifest = JSON.parse(await manifestFile.text()) as TafsirManifest
    if (!isTafsirManifest(manifest)) return
    manifest.parts.forEach((part) => {
      safeDelete(chunkTempFile(id, part.file))
      safeDelete(stagedFile(chunkPartFile(id, part.file)))
    })
  } catch {
    // Nothing to clean up when the manifest is missing or unreadable.
  }
}

export async function deleteTafsir(id: string): Promise<void> {
  suppressedUpdates.add(id)
  cancelTafsirDownload(id)
  try {
    if (isChunkedTafsir(id)) {
      const manifestFile = chunkManifestFile(id)
      if (manifestFile.exists) {
        try {
          const manifest = JSON.parse(await manifestFile.text()) as TafsirManifest
          if (isTafsirManifest(manifest)) {
            manifest.parts.forEach((part) => {
              const file = chunkPartFile(id, part.file)
              if (file.exists) file.delete()
              removeStaged(file)
            })
          }
        } catch {
          // Fall through to removing the whole directory below.
        }
      }
      const dir = bookDir(id)
      if (dir.exists) dir.delete()
    } else {
      const file = bookFile(id)
      if (file.exists) file.delete()
      removeStaged(file)
    }
  } finally {
    for (const key of [...entryCache.keys()]) {
      if (key === id || key.startsWith(`${id}:`)) entryCache.delete(key)
    }
    states = { ...states }
    delete states[id]
    emit()
    await setJson(DOWNLOAD_KEY, states)
    suppressedUpdates.delete(id)
  }
}

/** Read one verse from a downloaded book. Returns null when not downloaded. */
export async function readTafsirEntry(
  id: string,
  surah: number,
  verse: number,
): Promise<TafsirEntry | null> {
  if (!(await isTafsirReady(id))) return null
  const key = `${surah}:${verse}`

  if (!isChunkedTafsir(id)) {
    let map = entryCache.get(id)
    if (!map) {
      map = buildTafsirEntryMap(JSON.parse(await bookFile(id).text()))
      entryCache.set(id, map)
    }
    return map.get(key) ?? null
  }

  const manifest = JSON.parse(await chunkManifestFile(id).text()) as TafsirManifest
  const part = findTafsirPart(manifest, surah, verse)
  if (!part) return null
  const file = chunkPartFile(id, part.file)
  const cacheKey = `${id}:${file.name}`
  let map = entryCache.get(cacheKey)
  if (!map) {
    map = buildTafsirEntryMap(JSON.parse(await file.text()))
    entryCache.set(cacheKey, map)
  }
  return map.get(key) ?? null
}

/** Read a consecutive verse range for navigation inside the Tafsir reader. */
export async function readTafsirRange(
  id: string,
  surah: number,
  fromVerse: number,
  toVerse: number,
): Promise<TafsirEntry[]> {
  const entries: TafsirEntry[] = []
  for (let verse = fromVerse; verse <= toVerse; verse += 1) {
    const entry = await readTafsirEntry(id, surah, verse)
    if (entry) entries.push(entry)
  }
  return entries
}
