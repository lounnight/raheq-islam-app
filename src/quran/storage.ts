/**
 * Shared local persistence for Quran user data.
 *
 * Small JSON values live in AsyncStorage (same keys the existing screens use);
 * large audio/Tafsir binaries live in expo-file-system (see tafsir.ts/audio.ts).
 */

import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import type { NotesMap, SavedMap } from './types'

export const QURAN_STORAGE_KEYS = {
  page: 'raheq_quran_page',
  saved: 'raheq_quran_saved',
  notes: 'raheq_quran_notes',
  reciter: 'raheq_audio_reciter',
  tafsirDownloads: 'raheq_tafsir_downloads_v1',
  audioDownloads: 'raheq_audio_downloads_v1',
  audioAutoplay: 'raheq_audio_autoplay_v1',
  activeTafsir: 'raheq_active_tafsir_v1',
} as const

export function verseKey(surah: number, verse: number): string {
  return `${surah}:${verse}`
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage failures (private mode / quota) must not crash reading the Quran.
  }
}

/* ------------------------------------------------------------------ bookmarks */

let savedCache: SavedMap | null = null
let notesCache: NotesMap | null = null
const savedListeners = new Set<() => void>()
const notesListeners = new Set<() => void>()

function emitSaved() {
  savedListeners.forEach((listener) => listener())
}
function emitNotes() {
  notesListeners.forEach((listener) => listener())
}

export async function loadBookmarks(): Promise<SavedMap> {
  if (!savedCache) savedCache = await readJson<SavedMap>(QURAN_STORAGE_KEYS.saved, {})
  return savedCache
}

export async function loadNotes(): Promise<NotesMap> {
  if (!notesCache) notesCache = await readJson<NotesMap>(QURAN_STORAGE_KEYS.notes, {})
  return notesCache
}

function subscribeSaved(listener: () => void) {
  savedListeners.add(listener)
  return () => savedListeners.delete(listener)
}
function subscribeNotes(listener: () => void) {
  notesListeners.add(listener)
  return () => notesListeners.delete(listener)
}

/** Reactive view of bookmarks, shared by the reader and the Quran hub. */
export function useSavedMap(): SavedMap {
  return useSyncExternalStore(
    subscribeSaved,
    () => savedCache ?? EMPTY_SAVED,
    () => EMPTY_SAVED,
  )
}

/** Reactive view of notes, shared by the reader and the Quran hub. */
export function useNotesMap(): NotesMap {
  return useSyncExternalStore(
    subscribeNotes,
    () => notesCache ?? EMPTY_NOTES,
    () => EMPTY_NOTES,
  )
}

const EMPTY_SAVED: SavedMap = {}
const EMPTY_NOTES: NotesMap = {}

export async function initializeQuranStore(): Promise<void> {
  await Promise.all([loadBookmarks(), loadNotes()])
  emitSaved()
  emitNotes()
}

export async function toggleBookmark(surah: number, verse: number): Promise<boolean> {
  const map = { ...(await loadBookmarks()) }
  const key = verseKey(surah, verse)
  const next = !map[key]
  if (next) map[key] = true
  else delete map[key]
  savedCache = map
  emitSaved()
  await writeJson(QURAN_STORAGE_KEYS.saved, map)
  return next
}

export async function saveNote(surah: number, verse: number, text: string): Promise<void> {
  const map = { ...(await loadNotes()) }
  const key = verseKey(surah, verse)
  const trimmed = text.trim()
  if (trimmed) map[key] = trimmed
  else delete map[key]
  notesCache = map
  emitNotes()
  await writeJson(QURAN_STORAGE_KEYS.notes, map)
}

export async function deleteNote(surah: number, verse: number): Promise<void> {
  await saveNote(surah, verse, '')
}

/* ------------------------------------------------------------------ simple values */

export async function getString(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key)
  } catch {
    return null
  }
}

export async function setString(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export async function getJson<T>(key: string, fallback: T): Promise<T> {
  return readJson(key, fallback)
}

export async function setJson(key: string, value: unknown): Promise<void> {
  await writeJson(key, value)
}

export async function getActiveTafsirId(): Promise<string | null> {
  return getString(QURAN_STORAGE_KEYS.activeTafsir)
}

export async function setActiveTafsirId(id: string): Promise<void> {
  await setString(QURAN_STORAGE_KEYS.activeTafsir, id)
}

export async function getLastPage(): Promise<number> {
  const raw = await getString(QURAN_STORAGE_KEYS.page)
  const page = Number(raw)
  return Number.isFinite(page) && page >= 1 && page <= 604 ? page : 1
}

export async function setLastPage(page: number): Promise<void> {
  await setString(QURAN_STORAGE_KEYS.page, String(page))
}
