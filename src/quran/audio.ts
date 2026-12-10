/**
 * Continuous Quran audio: reciters, offline Surah downloads, and playback.
 *
 * Audio and timing files live in the app's Documents directory; only small
 * status/metadata JSON is persisted in AsyncStorage. Every Surah uses one
 * continuous file from Quran.com (the same source as the website) and the real
 * ayah boundaries shipped with that file for highlighting — never invented
 * per-verse timings.
 */

import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio'
import Constants from 'expo-constants'
import { Directory, File, Paths } from 'expo-file-system'
import { useSyncExternalStore } from 'react'

import {
  buildSurahTiming,
  readTimingResponse,
  validateTimingPayload,
  type QuranSurahTiming,
  type QuranTimingPayload,
} from './ayah-timing'
import { downloads } from './download-task'
import { fetchSurahs } from './data'
import {
  cursorForSourceStart,
  navigationNeedsAdjacentTiming,
  SerialCommandQueue,
  resolveNavigationStep,
  resolveStartTarget,
  type AyahCursor,
  type NavigationDirection,
} from './playback-controller'
import { hasVisiblePlaybackChange, resolveHighlightAyah } from './playback-sync'
import { getJson, getString, QURAN_STORAGE_KEYS, setJson, setString } from './storage'

/* ------------------------------------------------------------------ constants */

export const DEFAULT_RECITER_ID = '7' // Mishari Rashid al-`Afasy
export const TOTAL_SURAHS = 114
const RECITERS_URL = 'https://api.quran.com/api/v4/resources/recitations?language=ar'
const TRACK_URL = 'https://api.quran.com/api/v4/chapter_recitations'

const AUDIO_DIR = new Directory(Paths.document, 'raheq', 'audio')
const DOWNLOAD_KEY = QURAN_STORAGE_KEYS.audioDownloads
const AUTO_ADVANCE_KEY = QURAN_STORAGE_KEYS.audioAutoplay

/** Maps legacy per-ayah reciter ids used by older builds to continuous-audio ids. */
const LEGACY_RECITER_MAP: Record<string, string> = {
  'ar.alafasy': '7',
  'ar.husary': '6',
  'ar.husarymujawwad': '1',
  'ar.minshawi': '9',
  'ar.minshawimujawwad': '8',
  'ar.abdulsamad': '2',
  'ar.abdurrahmaansudais': '3',
  'ar.shaatree': '4',
  'ar.hanirifai': '5',
  'ar.saoodshuraym': '10',
  'ar.abdullahbasfar': '2',
}

/* ------------------------------------------------------------------ types */

export type AudioReciter = {
  id: string
  name: string
  englishName: string
  style: string | null
}

export type AudioDownloadStatus = {
  key: string
  reciter: string
  surah: number
  status: 'idle' | 'queued' | 'downloading' | 'paused' | 'ready' | 'error'
  bytesWritten: number
  bytesTotal: number
  fileSize: number
  error?: string
  updatedAt: number
}

export type AudioDownloadMap = Record<string, AudioDownloadStatus>

export type QuranPlaybackState = {
  reciter: string
  surah: number | null
  surahName: string | null
  playing: boolean
  currentTime: number
  duration: number
  /** Derived only from the native player's real position plus validated timing. */
  activeAyah: number | null
  /** User intent (play/seek/next/previous). Never used as a highlight. */
  targetAyah: number | null
  /** True only after the current source is loaded and seekable. */
  sourceReady: boolean
  timing: QuranSurahTiming | null
  isLoading: boolean
  /** Non-blocking explanation, e.g. a reciter missing one ayah's timing. */
  notice: string | null
  error: string | null
}

type PlaySurahOptions = {
  startAyah?: number
  autoPlay?: boolean
}

type DownloadResult = 'success' | 'failed' | 'cancelled' | 'skipped'

/* ------------------------------------------------------------------ reciters */

const FALLBACK_RECITERS: AudioReciter[] = [
  { id: '1', name: 'عبد الباسط عبد الصمد (مجوّد)', englishName: 'AbdulBaset AbdulSamad', style: 'Mujawwad' },
  { id: '2', name: 'عبد الباسط عبد الصمد (مرتّل)', englishName: 'AbdulBaset AbdulSamad', style: 'Murattal' },
  { id: '3', name: 'عبدالرحمن السديس', englishName: 'Abdur-Rahman as-Sudais', style: null },
  { id: '4', name: 'أبو بكر الشاطرى', englishName: 'Abu Bakr al-Shatri', style: null },
  { id: '5', name: 'هاني الرفاعي', englishName: 'Hani ar-Rifai', style: null },
  { id: '6', name: 'محمود خليل الحصري', englishName: 'Mahmoud Khalil Al-Husary', style: null },
  { id: '7', name: 'مشاري راشد العفاسي', englishName: 'Mishari Rashid al-`Afasy', style: null },
  { id: '8', name: 'محمد صديق المنشاوي (مجوّد)', englishName: 'Mohamed Siddiq al-Minshawi', style: 'Mujawwad' },
  { id: '9', name: 'محمد صديق المنشاوي (مرتّل)', englishName: 'Mohamed Siddiq al-Minshawi', style: 'Murattal' },
  { id: '10', name: 'سعود الشريم', englishName: 'Sa`ud ash-Shuraym', style: null },
  { id: '11', name: 'محمد الطبلاوي', englishName: 'Mohamed al-Tablawi', style: null },
  { id: '12', name: 'محمود خليل الحسري (المعلّم)', englishName: 'Mahmoud Khalil Al-Husary', style: 'Muallim' },
]

const STYLE_LABELS: Record<string, string> = {
  Mujawwad: 'مجوّد',
  Murattal: 'مرتّل',
  Muallim: 'المعلّم',
}

let reciters: AudioReciter[] = FALLBACK_RECITERS
let recitersPromise: Promise<AudioReciter[]> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function normalizeReciter(value: unknown): AudioReciter | null {
  if (!isRecord(value)) return null
  const id = value.id
  if (typeof id !== 'number' && typeof id !== 'string') return null
  const englishName = typeof value.reciter_name === 'string' ? value.reciter_name : ''
  const translated = isRecord(value.translated_name) && typeof value.translated_name.name === 'string'
    ? value.translated_name.name.trim()
    : ''
  const style = typeof value.style === 'string' ? value.style : null
  const base = translated || englishName || String(id)
  const name = style && STYLE_LABELS[style] ? `${base} (${STYLE_LABELS[style]})` : base
  return { id: String(id), name, englishName, style }
}

/** Reciters from the exact upstream endpoint used by the website API. */
export function fetchReciters(): Promise<AudioReciter[]> {
  if (!recitersPromise) {
    recitersPromise = (async () => {
      const response = await fetch(RECITERS_URL, { headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const json = (await response.json()) as { recitations?: unknown }
      const list = Array.isArray(json.recitations)
        ? json.recitations.map(normalizeReciter).filter((item): item is AudioReciter => item !== null)
        : []
      if (!list.length) throw new Error('Empty recitation list')
      list.sort((a, b) => Number(a.id) - Number(b.id))
      reciters = list
      return list
    })().catch((error) => {
      recitersPromise = null
      throw error
    })
  }
  return recitersPromise
}

export function getCachedReciters(): AudioReciter[] {
  return reciters
}

export function resolveReciterId(candidate: string | null | undefined): string {
  const id = LEGACY_RECITER_MAP[candidate ?? ''] ?? candidate ?? ''
  if (!id || !/^\d+$/.test(id)) return DEFAULT_RECITER_ID
  return reciters.some((reciter) => reciter.id === id) ? id : DEFAULT_RECITER_ID
}

export function getReciterName(id: string): string {
  return reciters.find((reciter) => reciter.id === id)?.name ?? `قارئ ${id}`
}

/* ------------------------------------------------------------------ stores */

let states: AudioDownloadMap = {}
const downloadListeners = new Set<() => void>()

let selectedReciterId = DEFAULT_RECITER_ID
const reciterListeners = new Set<() => void>()

let autoAdvance = true
const autoAdvanceListeners = new Set<() => void>()

let persistTimer: ReturnType<typeof setTimeout> | null = null

function emitDownloads() {
  downloadListeners.forEach((listener) => listener())
}

function subscribeDownloads(listener: () => void) {
  downloadListeners.add(listener)
  return () => downloadListeners.delete(listener)
}

function schedulePersist() {
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    void setJson(DOWNLOAD_KEY, states)
  }, 250)
}

function persistNow() {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  void setJson(DOWNLOAD_KEY, states)
}

export function useAudioDownloads(): AudioDownloadMap {
  return useSyncExternalStore(subscribeDownloads, () => states, () => states)
}

export function useSelectedReciterId(): string {
  return useSyncExternalStore(
    (listener) => {
      reciterListeners.add(listener)
      return () => reciterListeners.delete(listener)
    },
    () => selectedReciterId,
    () => selectedReciterId,
  )
}

export function useAutoAdvance(): boolean {
  return useSyncExternalStore(
    (listener) => {
      autoAdvanceListeners.add(listener)
      return () => autoAdvanceListeners.delete(listener)
    },
    () => autoAdvance,
    () => autoAdvance,
  )
}

function updateDownload(key: string, patch: Partial<AudioDownloadStatus>): AudioDownloadStatus {
  const previous: AudioDownloadStatus = states[key] ?? {
    key,
    reciter: key.split(':')[0] ?? DEFAULT_RECITER_ID,
    surah: Number(key.split(':')[1]) || 1,
    status: 'idle',
    bytesWritten: 0,
    bytesTotal: 0,
    fileSize: 0,
    updatedAt: Date.now(),
  }
  const next = { ...previous, ...patch, key, updatedAt: Date.now() }
  states = { ...states, [key]: next }
  emitDownloads()
  schedulePersist()
  return next
}

function removeDownloadState(key: string) {
  states = { ...states }
  delete states[key]
  emitDownloads()
  persistNow()
}

function ensureDirs() {
  AUDIO_DIR.create({ intermediates: true, idempotent: true })
}

export function audioFile(reciter: string, surah: number): File {
  return new File(AUDIO_DIR, reciter, `${surah}.mp3`)
}

export function audioTempFile(reciter: string, surah: number): File {
  return new File(AUDIO_DIR, reciter, `${surah}.mp3.part`)
}

export function timingFile(reciter: string, surah: number): File {
  return new File(AUDIO_DIR, reciter, `${surah}.json`)
}

function downloadKey(reciter: string, surah: number): string {
  return `${reciter}:${surah}`
}

function parseDownloadKey(key: string): { reciter: string; surah: number } {
  const [reciter, rawSurah] = key.split(':')
  return { reciter: reciter ?? DEFAULT_RECITER_ID, surah: Number(rawSurah) || 1 }
}

function isValidSurah(surah: number): boolean {
  return Number.isInteger(surah) && surah >= 1 && surah <= TOTAL_SURAHS
}

async function isAudioReady(reciter: string, surah: number): Promise<boolean> {
  const state = states[downloadKey(reciter, surah)]
  if (!state || state.status !== 'ready') return false
  try {
    const file = audioFile(reciter, surah)
    if (!file.exists || file.size <= 0) return false
    if (state.fileSize > 0 && file.size < state.fileSize * 0.98) return false
    return timingFile(reciter, surah).exists
  } catch {
    return false
  }
}

/** Load persisted state and reconcile it against files actually on disk. */
export async function initializeAudio(): Promise<void> {
  ensureDirs()

  const [savedStates, savedReciter, savedAutoAdvance] = await Promise.all([
    getJson<AudioDownloadMap>(DOWNLOAD_KEY, {}),
    getString(QURAN_STORAGE_KEYS.reciter),
    getJson<boolean>(AUTO_ADVANCE_KEY, true),
  ])
  states = savedStates ?? {}
  try { await fetchReciters() } catch { /* offline: keep cached/fallback list */ }
  selectedReciterId = resolveReciterId(savedReciter)
  autoAdvance = savedAutoAdvance !== false
  autoAdvanceListeners.forEach((listener) => listener())
  reciterListeners.forEach((listener) => listener())

  await Promise.all(
    Object.values(states).map(async (state) => {
      if (state.status === 'ready') {
        if (!(await isAudioReady(state.reciter, state.surah))) {
          const file = audioFile(state.reciter, state.surah)
          if (file.exists) {
            try { file.delete() } catch { /* ignore */ }
          }
          updateDownload(state.key, { status: 'error', error: 'ملف الصوت غير مكتمل، أعد المحاولة' })
        }
      } else if (state.status === 'downloading' || state.status === 'queued' || state.status === 'paused') {
        updateDownload(state.key, { status: 'error', error: 'انقطع التحميل، أعد المحاولة' })
      }
    }),
  )
  emitDownloads()
}

export async function selectReciter(id: string): Promise<void> {
  const resolved = resolveReciterId(id)
  // Changing the saved reciter does not interrupt an existing playback source.
  // `switchReciterForPlayback` is the only path that replaces a playing source.
  if (resolved === selectedReciterId) return
  selectedReciterId = resolved
  reciterListeners.forEach((listener) => listener())
  await setString(QURAN_STORAGE_KEYS.reciter, resolved)
}

export async function setAutoAdvance(value: boolean): Promise<void> {
  autoAdvance = value
  autoAdvanceListeners.forEach((listener) => listener())
  await setJson(AUTO_ADVANCE_KEY, value)
}

/* ------------------------------------------------------------------ timing cache */

const timingMemory = new Map<string, QuranSurahTiming>()
const timingInflight = new Map<string, Promise<QuranSurahTiming>>()

function isCachedTiming(value: unknown): value is QuranTimingPayload {
  if (!isRecord(value)) return false
  if (typeof value.audioUrl !== 'string' || !Number.isInteger(value.surah) || !Array.isArray(value.ayahs)) {
    return false
  }
  return value.ayahs.every((item) =>
    isRecord(item)
    && Number.isInteger(item.ayah)
    && typeof item.startMs === 'number'
    && (item.endMs === null || typeof item.endMs === 'number'))
}

function timingCacheKey(reciter: string, surah: number): string {
  return `${reciter}:${surah}`
}

function clearTimingMemory(reciter?: string, surah?: number): void {
  if (reciter === undefined || surah === undefined) {
    timingMemory.clear()
    return
  }
  timingMemory.delete(timingCacheKey(reciter, surah))
}

/** Read cached timing first so offline playback can still highlight ayahs. */
export async function getSurahTiming(
  reciter: string,
  surah: number,
  options?: { force?: boolean },
): Promise<QuranSurahTiming> {
  const key = timingCacheKey(reciter, surah)
  if (options?.force) {
    timingMemory.delete(key)
    timingInflight.delete(key)
  }
  const cached = timingMemory.get(key)
  if (cached) return cached
  const inflight = timingInflight.get(key)
  if (inflight) return inflight

  const promise = (async () => {
    const file = timingFile(reciter, surah)
    if (!options?.force && file.exists) {
      try {
        const parsed = JSON.parse(await file.text()) as unknown
        if (isCachedTiming(parsed)) {
          const cacheError = validateTimingPayload(parsed, reciter, surah)
          if (!cacheError) {
            const timing = buildSurahTiming(parsed)
            timingMemory.set(key, timing)
            return timing
          }
        }
      } catch {
        // A corrupt cache file is replaced by a fresh network response below.
      }
    }

    const response = await fetch(`${TRACK_URL}/${encodeURIComponent(reciter)}/${surah}?segments=true`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`تعذّر تحميل التلاوة (${response.status})`)
    const payload = readTimingResponse(await response.json(), reciter, surah)
    const error = payload ? validateTimingPayload(payload, reciter, surah) : 'بيانات التلاوة غير مكتملة'
    if (!payload || error) throw new Error(error ?? 'بيانات التلاوة غير مكتملة')

    const timing = buildSurahTiming(payload)
    ensureDirs()
    try {
      await file.write(JSON.stringify(payload))
    } catch {
      // Timing caching is best-effort; live playback still works.
    }
    timingMemory.set(key, timing)
    return timing
  })().catch((error) => {
    timingInflight.delete(key)
    throw error
  })

  timingInflight.set(key, promise)
  return promise
}

/* ------------------------------------------------------------------ download queue */

let downloadQueue: string[] = []
let queueRunning = false
let queuePaused = false
let queueResumeWaiter: (() => void) | null = null
const keyResumeWaiters = new Map<string, (() => void)[]>()
let sessionId = 0

function waitForKeyActive(key: string): Promise<void> {
  if (states[key]?.status !== 'paused') return Promise.resolve()
  return new Promise<void>((resolve) => {
    const list = keyResumeWaiters.get(key) ?? []
    list.push(resolve)
    keyResumeWaiters.set(key, list)
  })
}

function wakeKey(key: string): void {
  const list = keyResumeWaiters.get(key)
  keyResumeWaiters.delete(key)
  list?.forEach((resolve) => resolve())
}

function waitForQueueResume(): Promise<void> {
  if (!queuePaused) return Promise.resolve()
  return new Promise<void>((resolve) => {
    queueResumeWaiter = resolve
  })
}

function enqueue(keys: string[], front = false): void {
  const unique = keys.filter((key) => !downloadQueue.includes(key))
  if (front) downloadQueue = [...unique, ...downloadQueue]
  else downloadQueue = [...downloadQueue, ...unique]
  if (!queueRunning) void runQueue()
}

function removeFromQueue(keys: string[]): void {
  const remove = new Set(keys)
  downloadQueue = downloadQueue.filter((key) => !remove.has(key))
}

async function downloadOne(key: string, session: number): Promise<DownloadResult> {
  const { reciter, surah } = parseDownloadKey(key)
  if (!isValidSurah(surah)) return 'skipped'
  if (await isAudioReady(reciter, surah)) {
    updateDownload(key, { status: 'ready', error: undefined })
    return 'skipped'
  }

  ensureDirs()
  updateDownload(key, {
    status: 'downloading',
    bytesWritten: 0,
    bytesTotal: 0,
    error: undefined,
  })

  try {
    const timing = await getSurahTiming(reciter, surah)
    if (session !== sessionId) return 'cancelled'
    await waitForKeyActive(key)
    if (session !== sessionId || states[key]?.status === 'idle') return 'cancelled'
    updateDownload(key, { fileSize: timing.fileSize })
    if (timing.fileSize > 0 && Paths.availableDiskSpace > 0 && Paths.availableDiskSpace < timing.fileSize * 1.1) {
      throw new Error('مساحة التخزين غير كافية')
    }

    const temp = audioTempFile(reciter, surah)
    if (temp.exists) temp.delete()
    const target = audioFile(reciter, surah)
    let transferredTotal = 0
    await downloads.run(`audio:${key}`, timing.audioUrl, temp, (written, total) => {
      if (total > 0) transferredTotal = total
      const bytesTotal = total > 0 ? total : timing.fileSize
      updateDownload(key, { bytesWritten: written, bytesTotal })
    })
    if (session !== sessionId) return 'cancelled'

    // Quran.com's file_size is only a hint and often differs from the real MP3
    // (sometimes by >15%). Verify against the transfer's own Content-Length
    // and the bytes actually written instead of rejecting a complete file.
    if (!temp.exists || temp.size <= 0) {
      throw new Error('ملف الصوت غير مكتمل')
    }
    if (transferredTotal > 0 && temp.size < transferredTotal * 0.98) {
      throw new Error('ملف الصوت غير مكتمل')
    }
    await temp.move(target, { overwrite: true })
    clearTimingMemory(reciter, surah)
    const finalSize = target.size
    updateDownload(key, {
      status: 'ready',
      bytesWritten: finalSize,
      bytesTotal: finalSize,
      fileSize: finalSize,
      error: undefined,
    })
    return 'success'
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذّر التحميل'
    if (message === 'cancelled') {
      const temp = audioTempFile(reciter, surah)
      if (temp.exists) {
        try { temp.delete() } catch { /* ignore */ }
      }
      updateDownload(key, { status: 'idle', bytesWritten: 0, bytesTotal: 0, error: undefined })
      return 'cancelled'
    }
    updateDownload(key, { status: 'error', error: message })
    return 'failed'
  }
}

async function runQueue(): Promise<void> {
  if (queueRunning) return
  queueRunning = true
  const session = ++sessionId

  try {
    while (downloadQueue.length) {
      await waitForQueueResume()
      const key = downloadQueue[0]!
      const state = states[key]
      downloadQueue.shift()
      if (!state || state.status === 'ready' || state.status === 'paused') continue
      await downloadOne(key, session)
    }
  } finally {
    queueRunning = false
  }
}

/** Download one Surah for the selected (or given) reciter. */
export async function downloadAudioSurah(reciter: string, surah: number): Promise<void> {
  const key = downloadKey(reciter, surah)
  const state = states[key]
  if (!state || state.status === 'error' || state.status === 'idle') {
    updateDownload(key, { status: 'queued', error: undefined })
  }
  enqueue([key])
}

export function pauseAudioDownload(reciter: string, surah: number): void {
  const key = downloadKey(reciter, surah)
  downloads.pause(`audio:${key}`)
  removeFromQueue([key])
  if (states[key]?.status === 'downloading' || states[key]?.status === 'queued') {
    updateDownload(key, { status: 'paused' })
  }
}

export function resumeAudioDownload(reciter: string, surah: number): void {
  const key = downloadKey(reciter, surah)
  if (states[key]?.status !== 'paused') return
  updateDownload(key, { status: 'downloading' })
  wakeKey(key)
  if (!downloads.isActive(`audio:${key}`)) enqueue([key], true)
  else downloads.resume(`audio:${key}`)
}

export function cancelAudioDownload(reciter: string, surah: number): void {
  const key = downloadKey(reciter, surah)
  downloads.cancel(`audio:${key}`)
  removeFromQueue([key])
  wakeKey(key)
  const temp = audioTempFile(reciter, surah)
  if (temp.exists) {
    try { temp.delete() } catch { /* ignore */ }
  }
  if (states[key]) {
    updateDownload(key, { status: 'idle', bytesWritten: 0, bytesTotal: 0, error: undefined })
  }
}

export function retryAudioDownload(reciter: string, surah: number): void {
  const key = downloadKey(reciter, surah)
  updateDownload(key, { status: 'queued', error: undefined, bytesWritten: 0, bytesTotal: 0 })
  enqueue([key], true)
}

export async function deleteAudioDownload(reciter: string, surah: number): Promise<void> {
  cancelAudioDownload(reciter, surah)
  stopIfPlaying(reciter, surah)
  for (const file of [audioFile(reciter, surah), timingFile(reciter, surah)]) {
    if (file.exists) {
      try { file.delete() } catch { /* ignore */ }
    }
  }
  clearTimingMemory(reciter, surah)
  removeDownloadState(downloadKey(reciter, surah))
}

export function pauseAllAudioDownloads(): void {
  queuePaused = true
  for (const key of downloadQueue) {
    if (states[key]?.status === 'queued' || states[key]?.status === 'downloading') {
      updateDownload(key, { status: 'paused' })
    }
  }
  downloads.pausePrefix('audio:')
}

export function resumeAllAudioDownloads(): void {
  queuePaused = false
  const waiter = queueResumeWaiter
  queueResumeWaiter = null
  waiter?.()
  for (const key of downloadQueue) {
    if (states[key]?.status === 'paused') updateDownload(key, { status: 'queued' })
  }
  downloads.resumePrefix('audio:')
  keyResumeWaiters.forEach((list) => list.forEach((resolve) => resolve()))
  keyResumeWaiters.clear()
}

export function cancelAllAudioDownloads(): void {
  queuePaused = false
  const waiter = queueResumeWaiter
  queueResumeWaiter = null
  waiter?.()
  const keys = [...downloadQueue]
  downloads.cancelPrefix('audio:')
  keyResumeWaiters.forEach((list) => list.forEach((resolve) => resolve()))
  keyResumeWaiters.clear()
  downloadQueue = []
  for (const key of keys) {
    const { reciter, surah } = parseDownloadKey(key)
    const temp = audioTempFile(reciter, surah)
    if (temp.exists) {
      try { temp.delete() } catch { /* ignore */ }
    }
    if (states[key]) updateDownload(key, { status: 'idle', bytesWritten: 0, bytesTotal: 0, error: undefined })
  }
}

export function getAudioDownloadState(reciter: string, surah: number): AudioDownloadStatus | undefined {
  return states[downloadKey(reciter, surah)]
}

/* ------------------------------------------------------------------ playback */

/**
 * One player instance is reused for the whole app lifetime: replacing its
 * source avoids leaking native players and keeps the Android media session
 * (and therefore background playback) alive across surah changes.
 *
 * All source/seek commands are serialized through `enqueuePlayback` and carry
 * an epoch so a late promise cannot overwrite a newer command. The navigation
 * cursor is updated by the queued task itself, which means three rapid Next
 * taps resolve to three consecutive ayahs instead of three identical seeks.
 *
 * Native status ticks update a private live position but only emit a React
 * snapshot when a field the UI can see actually changes. `activeAyah` is always
 * derived from the real native position and validated timing — never from user
 * intent, an estimate, or a requested target.
 */

// expo-audio defaults to 500ms status ticks. Ayah boundaries can be only a few
// seconds apart for faster reciters, so 250ms was still visibly late. 50ms keeps
// the listener O(log n) per tick while bounding highlight latency to one native
// tick rather than a full UI frame cycle or the old wall-clock seek latch.
const STATUS_UPDATE_INTERVAL_MS = 50

const inExpoGo = Constants.appOwnership === 'expo'

let player: AudioPlayer | null = null
let statusSubscription: { remove(): void } | null = null
let audioModeReady = false
let loadedSource: string | null = null
let commandEpoch = 0
const playbackQueue = new SerialCommandQueue()
let desiredPlaying = false
let wasPlayingBeforeInterruption = false
let livePosition = 0
let liveDuration = 0
let liveBuffering = false
let loadPending = false
let recoveryTimer: ReturnType<typeof setTimeout> | null = null
let recoverySource: string | null = null
let finishHandledKey: string | null = null
let navigationCursor: AyahCursor | null = null
let lastFailureKind: 'timing' | 'network' | null = null
let playerDismissed = false
let followReciter = true
/** Dismissal suspends temporary highlighting without stopping background audio. */
let highlightEnabled = true
const surahNameCache = new Map<number, string>()

const initialPlayback: QuranPlaybackState = {
  reciter: DEFAULT_RECITER_ID,
  surah: null,
  surahName: null,
  playing: false,
  currentTime: 0,
  duration: 0,
  activeAyah: null,
  targetAyah: null,
  sourceReady: false,
  timing: null,
  isLoading: false,
  notice: null,
  error: null,
}
let playback: QuranPlaybackState = initialPlayback
const playbackListeners = new Set<() => void>()
const uiListeners = new Set<() => void>()

function isActive(epoch: number): boolean {
  return epoch === commandEpoch
}

function playbackSnapshot(): QuranPlaybackState {
  return {
    ...playback,
    currentTime: livePosition,
    duration: liveDuration,
    isLoading: loadPending || liveBuffering,
  }
}

function emitPlayback(): void {
  playbackListeners.forEach((listener) => listener())
}

function emitUi(): void {
  uiListeners.forEach((listener) => listener())
}

function subscribeUi(listener: () => void): () => void {
  uiListeners.add(listener)
  return () => uiListeners.delete(listener)
}

function commitPlayback(patch: Partial<QuranPlaybackState>, force = false): void {
  const next: QuranPlaybackState = {
    ...playback,
    ...patch,
    currentTime: patch.currentTime ?? livePosition,
    duration: patch.duration ?? liveDuration,
    isLoading: patch.isLoading ?? (loadPending || liveBuffering),
  }
  if (!force && !hasVisiblePlaybackChange(playback, next)) return
  playback = next
  // Notify React first so the native metadata call cannot delay the highlight.
  emitPlayback()
  updateLockScreenMetadata()
}

export function useQuranAudio(): QuranPlaybackState {
  return useSyncExternalStore(
    (listener) => {
      playbackListeners.add(listener)
      return () => playbackListeners.delete(listener)
    },
    () => playback,
    () => playback,
  )
}

/** The player panel is derived from the engine, not duplicated in screen state. */
export function usePlayerVisible(): boolean {
  return useSyncExternalStore(
    subscribeUi,
    () => !!playback.surah && !playerDismissed,
    () => false,
  )
}

export function useFollowReciter(): boolean {
  return useSyncExternalStore(
    subscribeUi,
    () => followReciter,
    () => true,
  )
}

/**
 * Hide the panel and clear temporary recitation highlighting without stopping
 * background playback. Bookmarks/notes live in a separate store and are kept.
 */
export function dismissPlayer(): void {
  playerDismissed = true
  followReciter = false
  highlightEnabled = false
  // Any late status tick, media-service reconnect or foreground event is now
  // gated by `highlightEnabled`, so it cannot re-highlight the dismissed ayah.
  commitPlayback({ activeAyah: null, targetAyah: null })
  emitUi()
}

export function setFollowReciter(value: boolean): void {
  if (followReciter === value) return
  followReciter = value
  emitUi()
}

/** Any new transport target re-shows the panel and re-enables page following. */
function beginNewTarget(): void {
  const changed = playerDismissed || !followReciter || !highlightEnabled
  playerDismissed = false
  followReciter = true
  highlightEnabled = true
  if (changed) emitUi()
}

/** Snapshot for diagnostics/tests; unlike the React store this includes live time. */
export function getPlayerStatusSnapshot(): QuranPlaybackState {
  return playbackSnapshot()
}

function enqueuePlayback<T>(task: (epoch: number) => Promise<T>): Promise<T> {
  // The epoch is intentionally NOT bumped per command: queued Next/Previous
  // taps must all execute. It only changes on stop/release, which abandons the
  // whole chain. Rapid commands are serialized by `playbackQueue` instead.
  const epoch = commandEpoch
  return playbackQueue.run(() => task(epoch))
}

function clearRecoveryTimer(): void {
  if (!recoveryTimer) return
  clearTimeout(recoveryTimer)
  recoveryTimer = null
}

function lockScreenMetadata(): { title: string; artist: string; albumTitle: string } {
  const surah = playback.surahName ?? (playback.surah ? `سورة ${playback.surah}` : 'القرآن الكريم')
  return {
    title: playback.activeAyah ? `${surah} · الآية ${playback.activeAyah}` : surah,
    artist: getReciterName(playback.reciter),
    albumTitle: 'القرآن الكريم',
  }
}

/**
 * Android needs this media session for sustained background playback. A single
 * AudioPlayer only exposes play/pause/seek commands, so next/previous track
 * buttons are hidden rather than shown as non-functional controls.
 */
function activateLockScreen(): void {
  if (inExpoGo || !player || !playback.surah) return
  try {
    player.setActiveForLockScreen(true, lockScreenMetadata(), {
      showNextTrack: false,
      showPreviousTrack: false,
      showSeekBackward: true,
      showSeekForward: true,
    })
  } catch {
    // Audio keeps playing in the foreground if the service is unavailable.
  }
}

function updateLockScreenMetadata(): void {
  if (inExpoGo || !player || !playback.surah) return
  try {
    player.updateLockScreenMetadata(lockScreenMetadata())
  } catch {
    // Metadata updates are best-effort.
  }
}

function deactivateLockScreen(): void {
  if (inExpoGo || !player) return
  try {
    player.clearLockScreenControls()
  } catch {
    // Ignore teardown errors from a service that was never bound.
  }
}

async function ensurePlayer(): Promise<AudioPlayer> {
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: STATUS_UPDATE_INTERVAL_MS })
    statusSubscription = player.addListener('playbackStatusUpdate', handleStatus)
  }
  if (!audioModeReady) {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    })
    audioModeReady = true
  }
  return player
}

async function getSurahName(surah: number): Promise<string> {
  const cached = surahNameCache.get(surah)
  if (cached) return cached
  let name = `سورة ${surah}`
  try {
    const list = await fetchSurahs()
    name = `سورة ${list.find((item) => item.number === surah)?.name ?? surah}`
  } catch {
    // Offline fallback keeps playback usable.
  }
  surahNameCache.set(surah, name)
  return name
}

/**
 * Status ticks are the only authority for the navigation cursor. While a
 * transport command is queued the cursor is owned by that command chain, so a
 * tick reporting the pre-seek position cannot erase a rapid Next/Previous.
 */
function syncCursorFromStatus(): void {
  if (playbackQueue.pending > 0 || !playback.surah || !playback.activeAyah) return
  navigationCursor = { surah: playback.surah, ayah: playback.activeAyah }
}

function currentNavigationCursor(): AyahCursor | null {
  if (navigationCursor) return navigationCursor
  if (!playback.surah) return null
  return playback.activeAyah
    ? { surah: playback.surah, ayah: playback.activeAyah }
    : cursorForSourceStart(playback.surah)
}

function scheduleInterruptionRecovery(): void {
  if (!wasPlayingBeforeInterruption || !recoverySource || !playback.surah || !playback.reciter) return
  clearRecoveryTimer()
  const epoch = commandEpoch
  const source = recoverySource
  const position = livePosition
  recoveryTimer = setTimeout(() => {
    recoveryTimer = null
    if (!isActive(epoch) || !player || !wasPlayingBeforeInterruption) return
    try {
      if (loadedSource !== source) {
        player.replace(source)
        loadedSource = source
      }
      void player.seekTo(position)
      desiredPlaying = true
      player.play()
    } catch {
      commitPlayback({ error: 'تعذّر استئناف التلاوة بعد الانقطاع' })
    }
  }, 400)
}

function handleFinish(): void {
  const surah = playback.surah
  const reciter = playback.reciter
  const key = `${reciter}:${surah}`
  if (finishHandledKey === key || !surah) return
  finishHandledKey = key

  if (autoAdvance && isValidSurah(surah + 1)) {
    desiredPlaying = true
    void playSurah(reciter, surah + 1)
    return
  }

  desiredPlaying = false
  wasPlayingBeforeInterruption = false
  player?.pause()
  deactivateLockScreen()
  commitPlayback({ playing: false, isLoading: false })
}

function handleStatus(status: AudioStatus): void {
  livePosition = Number.isFinite(status.currentTime) ? status.currentTime : 0
  liveDuration = Number.isFinite(status.duration) ? status.duration : 0
  liveBuffering = Boolean(status.isBuffering)
  if (status.playing) wasPlayingBeforeInterruption = true

  const patch: Partial<QuranPlaybackState> = {}
  const playing = Boolean(status.playing) && !status.didJustFinish
  if (playing !== playback.playing) patch.playing = playing
  const loading = loadPending || liveBuffering
  if (loading !== playback.isLoading) patch.isLoading = loading
  // Only the native layer can set an error here. Never clear a domain error we
  // deliberately committed (e.g. "no timing for the previous surah") on a tick.
  if (status.error && !status.didJustFinish && status.error !== playback.error) {
    patch.error = status.error
  }

  // Derive directly from every native tick. The previous implementation held a
  // 1.2s wall-clock latch after each seek; if the first post-seek tick was not
  // within an arbitrary one-second window, highlighting stayed cleared until
  // the latch expired. That was the intermittent "late highlight" users saw,
  // especially on reciters whose streams seek to a nearby keyframe.
  const activeAyah = resolveHighlightAyah({
    timing: playback.sourceReady ? playback.timing : null,
    positionSeconds: livePosition,
    highlightEnabled,
  })
  if (activeAyah !== playback.activeAyah) patch.activeAyah = activeAyah

  if (Object.keys(patch).length > 0) commitPlayback(patch)
  syncCursorFromStatus()
  if (status.mediaServicesDidReset) scheduleInterruptionRecovery()
  if (status.didJustFinish) handleFinish()
}

function stopIfPlaying(reciter: string, surah: number): void {
  if (playback.reciter === reciter && playback.surah === surah) stopPlayback()
}

async function performPlay(
  targetReciter: string,
  targetSurah: number,
  options: PlaySurahOptions | undefined,
  epoch: number,
  allowMissingStartAyah = false,
): Promise<boolean> {
  if (!isActive(epoch)) return false
  clearRecoveryTimer()
  finishHandledKey = null
  lastFailureKind = null
  loadPending = true
  desiredPlaying = options?.autoPlay !== false
  const requestedAyah = options?.startAyah ?? null

  commitPlayback({
    reciter: targetReciter,
    surah: targetSurah,
    surahName: surahNameCache.get(targetSurah) ?? `سورة ${targetSurah}`,
    activeAyah: null,
    targetAyah: requestedAyah,
    sourceReady: false,
    timing: null,
    playing: false,
    isLoading: true,
    notice: null,
    error: null,
  })
  navigationCursor = requestedAyah !== null
    ? { surah: targetSurah, ayah: requestedAyah }
    : cursorForSourceStart(targetSurah)

  try {
    const [timing, name, offline] = await Promise.all([
      getSurahTiming(targetReciter, targetSurah),
      getSurahName(targetSurah),
      isAudioReady(targetReciter, targetSurah),
    ])
    if (!isActive(epoch)) return false

    const start = resolveStartTarget(timing, requestedAyah, {
      allowFallbackStart: allowMissingStartAyah,
    })
    if (start.type === 'blocked') {
      lastFailureKind = 'timing'
      throw new Error(start.reason)
    }

    const source = offline ? audioFile(targetReciter, targetSurah).uri : timing.audioUrl
    const instance = await ensurePlayer()
    if (!isActive(epoch)) return false

    if (loadedSource !== source) {
      instance.replace(source)
      loadedSource = source
    }
    recoverySource = source

    await instance.seekTo(start.startTime)
    if (!isActive(epoch)) return false

    livePosition = Number.isFinite(instance.currentTime) ? instance.currentTime : start.startTime
    liveDuration = Number.isFinite(instance.duration) ? instance.duration : 0
    const activeAyah = resolveHighlightAyah({
      timing,
      positionSeconds: livePosition,
      highlightEnabled,
    })

    navigationCursor = start.cursor
    loadPending = false
    commitPlayback({
      reciter: targetReciter,
      surah: targetSurah,
      surahName: name,
      timing,
      activeAyah,
      targetAyah: requestedAyah,
      sourceReady: true,
      isLoading: liveBuffering,
      notice: start.type === 'fromStart' && start.fallback
        ? 'التوقيت غير متوفر لهذه الآية؛ بدأنا من أول آية متاحة'
        : null,
      error: null,
    })
    activateLockScreen()
    if (desiredPlaying) instance.play()
    return true
  } catch (error) {
    if (!isActive(epoch)) return false
    if (!lastFailureKind) lastFailureKind = 'network'
    loadPending = false
    desiredPlaying = false
    wasPlayingBeforeInterruption = false
    navigationCursor = null
    commitPlayback({
      playing: false,
      activeAyah: null,
      targetAyah: null,
      sourceReady: false,
      isLoading: false,
      notice: null,
      error: error instanceof Error ? error.message : 'تعذّر تشغيل التلاوة',
    })
    return false
  }
}

async function performSeek(
  targetTime: number,
  epoch: number,
  cursor: AyahCursor,
): Promise<void> {
  if (!isActive(epoch) || !player || !playback.timing || !playback.surah) return
  await player.seekTo(targetTime)
  if (!isActive(epoch)) return

  livePosition = Number.isFinite(player.currentTime) ? player.currentTime : targetTime
  liveDuration = Number.isFinite(player.duration) ? player.duration : liveDuration
  navigationCursor = cursor
  commitPlayback({
    activeAyah: resolveHighlightAyah({
      timing: playback.timing,
      positionSeconds: livePosition,
      highlightEnabled,
    }),
    targetAyah: cursor.ayah,
    notice: null,
    error: null,
  })
}

/**
 * Play a Surah from its saved offline file or the upstream stream, starting at
 * the exact `timestamp_from` of the requested ayah. If that ayah has no real
 * timing entry the request is refused with a visible reason instead of guessing.
 */
export async function playSurah(
  reciter: string,
  surah: number,
  options?: PlaySurahOptions,
): Promise<void> {
  if (!isValidSurah(surah)) return
  const requestedAyah = options?.startAyah ?? null
  navigationCursor = requestedAyah !== null
    ? { surah, ayah: requestedAyah }
    : cursorForSourceStart(surah)
  beginNewTarget()
  await enqueuePlayback((epoch) => performPlay(reciter, surah, options, epoch))
}

async function retryPlayback(): Promise<void> {
  const surah = playback.surah
  if (!surah) {
    await playSurah(playback.reciter, 1)
    return
  }
  const cursor = currentNavigationCursor() ?? cursorForSourceStart(surah)
  navigationCursor = cursor
  beginNewTarget()
  await enqueuePlayback((epoch) => performPlay(
    playback.reciter,
    surah,
    { startAyah: cursor.ayah ?? undefined },
    epoch,
    lastFailureKind === 'timing',
  ))
}

export function togglePlayback(): void {
  // While a source is loading the play button flips the *desired* state. It
  // must not enqueue a second load, otherwise a quick double tap would create
  // competing native commands.
  if (loadPending) {
    if (desiredPlaying) pausePlayback()
    else {
      desiredPlaying = true
      commitPlayback({ isLoading: true })
    }
    return
  }
  if (!player || !playback.surah || !playback.sourceReady || playback.error) {
    void retryPlayback()
    return
  }
  if (playback.playing) pausePlayback()
  else resume()
}

export function resume(): void {
  if (loadPending) {
    desiredPlaying = true
    return
  }
  if (!player || !playback.surah || !playback.sourceReady || playback.error) {
    void retryPlayback()
    return
  }
  desiredPlaying = true
  if (!player.playing) player.play()
  activateLockScreen()
}

export function pausePlayback(): void {
  desiredPlaying = false
  wasPlayingBeforeInterruption = false
  player?.pause()
  commitPlayback({ playing: false })
}

export function stopPlayback(): void {
  // Abandon every queued command so no late seek can restart stopped audio.
  commandEpoch += 1
  desiredPlaying = false
  wasPlayingBeforeInterruption = false
  clearRecoveryTimer()
  player?.pause()
  deactivateLockScreen()
  livePosition = 0
  liveDuration = 0
  liveBuffering = false
  loadPending = false
  navigationCursor = null
  lastFailureKind = null
  commitPlayback({
    playing: false,
    currentTime: 0,
    duration: 0,
    activeAyah: null,
    targetAyah: null,
    sourceReady: false,
    isLoading: false,
    notice: null,
    error: null,
  }, true)
}

/** Seek to an ayah using its real start time from the surah timing payload. */
export function seekToAyah(ayah: number): Promise<void> {
  const { timing, surah } = playback
  if (!timing || !surah) return Promise.resolve()
  const start = resolveStartTarget(timing, ayah)
  if (start.type !== 'exact') {
    commitPlayback({
      error: start.type === 'blocked' ? start.reason : 'لا توجد توقيتات دقيقة للآية المحددة',
    })
    return Promise.resolve()
  }
  const cursor: AyahCursor = { surah, ayah }
  navigationCursor = cursor
  lastFailureKind = null
  beginNewTarget()
  return enqueuePlayback((epoch) => performSeek(start.startTime, epoch, cursor))
}

/**
 * Move one ayah in the given direction. The target is resolved inside the
 * command queue from the projected cursor, so rapid taps are all honoured in
 * order instead of recomputing from a stale status snapshot.
 */
function navigateAyah(direction: NavigationDirection): Promise<void> {
  lastFailureKind = null
  beginNewTarget()
  return enqueuePlayback(async (epoch) => {
    const cursor = currentNavigationCursor()
    const reciter = playback.reciter
    if (!cursor) return

    let timing = cursor.surah === playback.surah ? playback.timing : null
    if (!timing) {
      try {
        timing = await getSurahTiming(reciter, cursor.surah)
      } catch (error) {
        if (!isActive(epoch)) return
        commitPlayback({ error: error instanceof Error ? error.message : 'لا تتوفر توقيتات دقيقة' })
        return
      }
    }
    if (!isActive(epoch) || !timing) return

    let adjacentTiming: QuranSurahTiming | null = null
    if (navigationNeedsAdjacentTiming({ cursor, timing, direction })) {
      const adjacentSurah = cursor.surah + direction
      if (isValidSurah(adjacentSurah)) {
        try {
          adjacentTiming = await getSurahTiming(reciter, adjacentSurah)
        } catch (error) {
          if (!isActive(epoch)) return
          commitPlayback({
            error: error instanceof Error ? error.message : 'لا تتوفر توقيتات السورة المجاورة',
          })
          return
        }
      }
    }
    if (!isActive(epoch)) return

    const resolution = resolveNavigationStep({
      cursor,
      timing,
      direction,
      adjacentTiming,
      totalSurahs: TOTAL_SURAHS,
    })
    if (resolution.type === 'blocked') {
      commitPlayback({ error: resolution.reason })
      navigationCursor = cursor
      return
    }

    navigationCursor = resolution.cursor
    if (resolution.type === 'seek') {
      await performSeek(resolution.startTime, epoch, resolution.cursor)
      return
    }
    await performPlay(reciter, resolution.surah, { startAyah: resolution.startAyah }, epoch)
  })
}

/** Move to the next ayah; cross into the next surah at its first timed ayah. */
export function goToNextAyah(): Promise<void> {
  return navigateAyah(1)
}

/** Move to the previous ayah; cross into the previous surah at its last timed ayah. */
export function goToPreviousAyah(): Promise<void> {
  return navigateAyah(-1)
}

/** Switch reciter without losing the current surah/ayah or leaving stale playback. */
export async function switchReciterForPlayback(reciterId: string): Promise<void> {
  const id = resolveReciterId(reciterId)
  const surah = playback.surah
  if (!surah) {
    await selectReciter(id)
    return
  }
  const cursor = currentNavigationCursor() ?? cursorForSourceStart(surah)
  const switched = await enqueuePlayback((epoch) =>
    performPlay(id, surah, cursor.ayah ? { startAyah: cursor.ayah } : undefined, epoch, true))
  if (switched) await selectReciter(id)
}

/** Re-read native state after the app returns from the background. */
export async function syncPlaybackAfterForeground(): Promise<void> {
  if (!player || !playback.surah) return
  livePosition = Number.isFinite(player.currentTime) ? player.currentTime : livePosition
  liveDuration = Number.isFinite(player.duration) ? player.duration : liveDuration
  const activeAyah = resolveHighlightAyah({
    timing: playback.sourceReady ? playback.timing : null,
    positionSeconds: livePosition,
    highlightEnabled,
  })
  commitPlayback({ playing: player.playing, activeAyah, isLoading: liveBuffering })
  syncCursorFromStatus()
  if (player.playing) activateLockScreen()
}

export function releaseAudio(): void {
  commandEpoch += 1
  clearRecoveryTimer()
  statusSubscription?.remove()
  statusSubscription = null
  deactivateLockScreen()
  player?.remove()
  player = null
  loadedSource = null
  recoverySource = null
  audioModeReady = false
  desiredPlaying = false
  wasPlayingBeforeInterruption = false
  livePosition = 0
  liveDuration = 0
  liveBuffering = false
  loadPending = false
  navigationCursor = null
  lastFailureKind = null
  playerDismissed = false
  followReciter = true
  highlightEnabled = true
  playback = initialPlayback
  emitPlayback()
  emitUi()
}
