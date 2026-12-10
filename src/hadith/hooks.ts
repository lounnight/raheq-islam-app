import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { curatedHadith } from '../data'
import {
  FALLBACK_COLLECTIONS,
  dailyHadithNumber,
  filterHadithsLocally,
  getCollections,
  getCollectionPage,
  getHadith,
  getRandomHadith,
  isKnownCollectionKey,
  searchHadiths,
  type Hadith,
  type HadithCollection,
} from './api'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'حدث خطأ غير متوقع'
}

/** Curated hadiths are shown when the API cannot be reached. */
export const CURATED_HADITHS: Hadith[] = curatedHadith.map((item) => ({
  id: `curated-${item.id}`,
  collection: 'curated',
  collectionName: item.book,
  number: String(item.number),
  arabic: `${item.narrator} ${item.text}`.trim(),
  english: null,
  grade: item.grade,
}))

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function useHadithCollections() {
  const [collections, setCollections] = useState<HadithCollection[]>(FALLBACK_COLLECTIONS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [fromApi, setFromApi] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    getCollections({ fresh: refreshKey > 0 })
      .then((list) => {
        if (!active) return
        setCollections(list)
        setFromApi(true)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setCollections(FALLBACK_COLLECTIONS)
        setFromApi(false)
        setError(errorMessage(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshKey])

  const refresh = useCallback(() => {
    setLoading(true)
    setRefreshKey((key) => key + 1)
  }, [])

  return { collections, loading, error, fromApi, refresh }
}

type FeedState = {
  key: string
  items: Hadith[]
  page: number
  totalPages: number
  loading: boolean
  error: string | null
}

function freshFeedState(key: string): FeedState {
  return {
    key,
    items: [],
    page: 0,
    totalPages: 0,
    loading: Boolean(key),
    error: key ? null : `مجموعة «${key}» غير متاحة`,
  }
}

export function useHadithFeed(collection: string, pageSize = 20) {
  const key = isKnownCollectionKey(collection) ? collection : ''
  const [state, setState] = useState<FeedState>(() => freshFeedState(key))
  const [reloadKey, setReloadKey] = useState(0)
  const requestId = useRef(0)
  // Deriving the reset state during render keeps the effect free of
  // synchronous setState calls when the route parameter changes.
  const current = state.key === key ? state : freshFeedState(key)

  useEffect(() => {
    if (!key) return
    let active = true
    const id = ++requestId.current

    getCollectionPage(key, 1, pageSize)
      .then((result) => {
        if (!active || id !== requestId.current) return
        setState((previous) =>
          previous.key === key
            ? {
                ...previous,
                items: result.items,
                page: result.page,
                totalPages: result.totalPages,
                error: null,
              }
            : previous,
        )
      })
      .catch((cause: unknown) => {
        if (!active || id !== requestId.current) return
        setState((previous) =>
          previous.key === key ? { ...previous, error: errorMessage(cause) } : previous,
        )
      })
      .finally(() => {
        if (active && id === requestId.current) {
          setState((previous) => (previous.key === key ? { ...previous, loading: false } : previous))
        }
      })

    return () => {
      active = false
    }
  }, [key, pageSize, reloadKey])

  const loadMore = useCallback(() => {
    if (!key || current.loading || current.error || (current.totalPages > 0 && current.page >= current.totalPages)) return
    const id = ++requestId.current
    setState((previous) => ({ ...previous, loading: true, error: null }))
    getCollectionPage(key, current.page + 1, pageSize)
      .then((result) => {
        if (id !== requestId.current) return
        setState((previous) => {
          if (previous.key !== key) return previous
          const seen = new Set(previous.items.map((item) => item.id))
          return {
            ...previous,
            items: [...previous.items, ...result.items.filter((item) => !seen.has(item.id))],
            page: result.page,
            totalPages: result.totalPages,
          }
        })
      })
      .catch((cause: unknown) => {
        if (id !== requestId.current) return
        setState((previous) => (previous.key === key ? { ...previous, error: errorMessage(cause) } : previous))
      })
      .finally(() => {
        if (id !== requestId.current) return
        setState((previous) => (previous.key === key ? { ...previous, loading: false } : previous))
      })
  }, [current.error, current.loading, current.page, current.totalPages, key, pageSize])

  const refresh = useCallback(() => {
    setState(freshFeedState(key))
    setReloadKey((value) => value + 1)
  }, [key])

  return {
    items: current.items,
    loading: current.loading,
    error: current.error,
    hasMore: Boolean(key) && (current.totalPages === 0 || current.page < current.totalPages),
    loadMore,
    refresh,
  }
}

export type HadithSearch = {
  results: Hadith[] | null
  loading: boolean
  error: string | null
  /** `local` means Arabic/curated results; `api` means source-wide English search. */
  source: 'local' | 'api' | null
}

type SearchState = {
  needle: string
  results: Hadith[] | null
  loading: boolean
  error: string | null
}

const EMPTY_ITEMS: Hadith[] = []

export function useHadithSearch(query: string, collection?: string, localItems: Hadith[] = EMPTY_ITEMS): HadithSearch {
  const needle = query.trim()
  const isLocalQuery = /[\u0600-\u06FF]/.test(needle)
  const localResults = useMemo(
    () => (isLocalQuery ? filterHadithsLocally([...localItems, ...CURATED_HADITHS], needle) : null),
    [isLocalQuery, localItems, needle],
  )
  const [apiState, setApiState] = useState<SearchState>({ needle: '', results: null, loading: false, error: null })

  useEffect(() => {
    if (!needle || localResults) return
    let active = true
    searchHadiths(needle, collection, 25)
      .then((results) => {
        if (active) setApiState({ needle, results, loading: false, error: null })
      })
      .catch((cause: unknown) => {
        if (active) setApiState({ needle, results: [], loading: false, error: errorMessage(cause) })
      })
    return () => {
      active = false
    }
  }, [collection, localResults, needle])

  if (localResults) {
    return { results: localResults.slice(0, 50), loading: false, error: null, source: 'local' }
  }
  const current = apiState.needle === needle
    ? apiState
    : { needle, results: null, loading: Boolean(needle), error: null }
  return { results: current.results, loading: current.loading, error: current.error, source: needle ? 'api' : null }
}

type HadithOfDayState = {
  hadith: Hadith
  loading: boolean
}

export function useDailyHadith() {
  const [state, setState] = useState<HadithOfDayState>({ hadith: CURATED_HADITHS[0]!, loading: true })

  useEffect(() => {
    let active = true
    // A fixed number for the day keeps the card stable across refreshes while
    // still rotating automatically, and avoids the random endpoint being
    // called on every home-screen mount.
    getHadith('bukhari', String(dailyHadithNumber()))
      .then((result) => {
        if (active && result.arabic) setState({ hadith: result, loading: false })
      })
      .catch(() => {
        // Keep the curated fallback already in state.
        if (active) setState((previous) => ({ ...previous, loading: false }))
      })
      .finally(() => {
        if (active) setState((previous) => ({ ...previous, loading: false }))
      })
    return () => {
      active = false
    }
  }, [])

  return state
}

type RandomState = {
  hadith: Hadith
  loading: boolean
  error: string | null
}

export function useRandomHadith() {
  const [state, setState] = useState<RandomState>({ hadith: CURATED_HADITHS[0]!, loading: true, error: null })
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    let active = true
    getRandomHadith()
      .then((next) => {
        if (!active || !mounted.current) return
        if (!next.arabic) throw new Error('الحديث الذي وصل فارغ')
        setState({ hadith: next, loading: false, error: null })
      })
      .catch((cause: unknown) => {
        if (active && mounted.current) setState((previous) => ({ ...previous, loading: false, error: errorMessage(cause) }))
      })
      .finally(() => {
        if (active && mounted.current) setState((previous) => ({ ...previous, loading: false }))
      })
    return () => {
      active = false
      mounted.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    setState((previous) => ({ ...previous, loading: true }))
    try {
      const next = await getRandomHadith()
      if (!mounted.current) return
      if (!next.arabic) throw new Error('الحديث الذي وصل فارغ')
      setState({ hadith: next, loading: false, error: null })
    } catch (cause: unknown) {
      if (mounted.current) setState((previous) => ({ ...previous, loading: false, error: errorMessage(cause) }))
    }
  }, [])

  return { ...state, refresh }
}
