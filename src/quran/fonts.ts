/**
 * QCF2 font loading for React Native / Expo.
 *
 * React Native cannot use the browser FontFace API, so we use expo-font's
 * loadAsync() to load page-specific QCF2 TrueType fonts on demand.
 * Each font is cached globally so it is only loaded once per session.
 */

import * as ExpoFont from 'expo-font'
import { useEffect, useState } from 'react'
import { pageFontName, pageFontUrl } from './data'
import type { QcfFontStatus } from './types'

// Global font status store
const fontStatusMap = new Map<string, QcfFontStatus>()

type Listener = (status: QcfFontStatus) => void
const listenersMap = new Map<string, Listener[]>()

function subscribe(fontFamily: string, listener: Listener): () => void {
  const existing = listenersMap.get(fontFamily) ?? []
  existing.push(listener)
  listenersMap.set(fontFamily, existing)
  return () => {
    const remaining = (listenersMap.get(fontFamily) ?? []).filter((l) => l !== listener)
    if (remaining.length) listenersMap.set(fontFamily, remaining)
    else listenersMap.delete(fontFamily)
  }
}

function emit(fontFamily: string, status: QcfFontStatus) {
  fontStatusMap.set(fontFamily, status)
  ;(listenersMap.get(fontFamily) ?? []).forEach((l) => l(status))
}

const inFlight = new Set<string>()

async function loadQcfFont(page: number): Promise<void> {
  const name = pageFontName(page)
  const url = pageFontUrl(page)

  if (fontStatusMap.get(name) === 'ready') return
  if (inFlight.has(name)) return

  inFlight.add(name)
  try {
    await ExpoFont.loadAsync({ [name]: { uri: url } })
    emit(name, 'ready')
  } catch (err) {
    console.warn(`[qcf-font] Failed to load font for page ${page}:`, err)
    emit(name, 'error')
  } finally {
    inFlight.delete(name)
  }
}

/**
 * Hook that loads the QCF2 font for the given page on mount and returns its
 * status. While loading, `status` is 'loading'; after success it's 'ready'.
 */
export function useQcfFont(page: number): { fontFamily: string; status: QcfFontStatus } {
  const fontFamily = pageFontName(page)

  const [status, setStatus] = useState<QcfFontStatus>(
    () => fontStatusMap.get(fontFamily) ?? 'loading'
  )

  useEffect(() => {
    let mounted = true
    const apply = (s: QcfFontStatus) => { if (mounted) setStatus(s) }

    const current = fontStatusMap.get(fontFamily)
    if (current === 'ready') {
      apply('ready')
      return
    }

    if (current === 'loading' || inFlight.has(fontFamily)) {
      apply('loading')
      const unsub = subscribe(fontFamily, apply)
      return () => { mounted = false; unsub() }
    }

    // Trigger load
    fontStatusMap.set(fontFamily, 'loading')
    apply('loading')
    const unsub = subscribe(fontFamily, apply)
    loadQcfFont(page)

    return () => {
      mounted = false
      unsub()
    }
  }, [page, fontFamily])

  return { fontFamily, status }
}

/**
 * Eagerly prefetch fonts for adjacent pages (current, prev, next).
 * Call this inside the reader after the current page font has loaded.
 */
export function prefetchAdjacentFonts(page: number): void {
  for (const p of [page - 1, page, page + 1]) {
    if (p >= 1 && p <= 604) {
      const name = pageFontName(p)
      if (!fontStatusMap.has(name) && !inFlight.has(name)) {
        loadQcfFont(p)
      }
    }
  }
}
