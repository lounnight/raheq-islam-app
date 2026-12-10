/**
 * Hadith data layer.
 *
 * All hadiths are fetched from the public UmmahAPI hadith service (no API key),
 * which serves the fawazahmed0/hadith-api dataset. Responses are cached in
 * memory so navigating between screens does not repeat requests, and a small
 * curated set is kept as an offline fallback.
 *
 * API docs: https://www.ummahapi.com/api/docs
 */

export const HADITH_API_BASE = 'https://www.ummahapi.com/api/hadith'

export type HadithCollection = {
  key: string
  name: string
  arabicName: string
  author: string
  reliability: string
  totalHadiths: number
}

export type Hadith = {
  id: string
  collection: string
  collectionName: string
  number: string
  arabic: string
  english: string | null
  grade: string | null
}

export type HadithPage = {
  items: Hadith[]
  page: number
  total: number
  totalPages: number
}

/** Used when the network is unavailable or the service returns an error. */
export const FALLBACK_COLLECTIONS: HadithCollection[] = [
  { key: 'bukhari', name: 'Sahih al-Bukhari', arabicName: 'صحيح البخاري', author: 'الإمام البخاري', reliability: 'صحيح', totalHadiths: 7580 },
  { key: 'muslim', name: 'Sahih Muslim', arabicName: 'صحيح مسلم', author: 'الإمام مسلم', reliability: 'صحيح', totalHadiths: 7360 },
  { key: 'abudawud', name: 'Sunan Abu Dawud', arabicName: 'سنن أبي داود', author: 'أبو داود', reliability: 'حسن/صحيح', totalHadiths: 5272 },
  { key: 'tirmidhi', name: 'Jami at-Tirmidhi', arabicName: 'جامع الترمذي', author: 'الترمذي', reliability: 'حسن/صحيح', totalHadiths: 3926 },
  { key: 'nasai', name: "Sunan an-Nasa'i", arabicName: 'سنن النسائي', author: 'النسائي', reliability: 'صحيح', totalHadiths: 5679 },
  { key: 'ibnmajah', name: 'Sunan Ibn Majah', arabicName: 'سنن ابن ماجه', author: 'ابن ماجه', reliability: 'حسن/صحيح', totalHadiths: 4340 },
  { key: 'malik', name: 'Muwatta Malik', arabicName: 'موطأ مالك', author: 'الإمام مالك', reliability: 'صحيح', totalHadiths: 1829 },
  { key: 'nawawi', name: "Nawawi's 40 Hadith", arabicName: 'الأربعون النووية', author: 'الإمام النووي', reliability: 'متنوع', totalHadiths: 42 },
  { key: 'qudsi', name: '40 Hadith Qudsi', arabicName: 'الأحاديث القدسية', author: 'متنوع', reliability: 'متنوع', totalHadiths: 40 },
  { key: 'dehlawi', name: "Shah Waliullah's 40 Hadith", arabicName: 'الأربعون لولي الله الدهلوي', author: 'شاه ولي الله الدهلوي', reliability: 'متنوع', totalHadiths: 40 },
]

const TTL = {
  collections: 10 * 60_000,
  page: 5 * 60_000,
  hadith: 10 * 60_000,
  search: 2 * 60_000,
} as const

const REQUEST_TIMEOUT_MS = 15_000
const BUKHARI_TOTAL = 7580

type ApiEnvelope<T> = {
  success?: boolean
  data?: T
  error?: { message?: string }
}

type ApiCollection = {
  key?: unknown
  name?: unknown
  arabic_name?: unknown
  author?: unknown
  reliability?: unknown
  total_hadiths?: unknown
}

type ApiHadith = {
  id?: unknown
  collection?: unknown
  collection_name?: unknown
  hadithnumber?: unknown
  arabic?: unknown
  english?: unknown
  grade?: unknown
}

const cache = new Map<string, { value: unknown; expiresAt: number }>()
const pending = new Map<string, Promise<unknown>>()

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function number(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.value as T

  const running = pending.get(key)
  if (running) return running as Promise<T>

  const promise = loader()
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + ttlMs })
      return value
    })
    .finally(() => {
      pending.delete(key)
    })
  pending.set(key, promise)
  return promise
}

async function fetchJson<T>(path: string): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${HADITH_API_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const payload = (await response.json()) as ApiEnvelope<T>
    if (payload.success === false) {
      throw new Error(payload.error?.message || 'أعاد المصدر استجابة غير ناجحة')
    }
    if (payload.data === undefined || payload.data === null) {
      throw new Error('استجابة غير صالحة من مصدر الأحاديث')
    }
    return payload.data
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('انتهت مهلة الاتصال بمصدر الأحاديث')
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

function toCollection(raw: ApiCollection): HadithCollection | null {
  const key = text(raw.key).toLowerCase()
  if (!key) return null
  return {
    key,
    name: text(raw.name, key),
    arabicName: text(raw.arabic_name, text(raw.name, key)),
    author: text(raw.author),
    reliability: text(raw.reliability),
    totalHadiths: Math.max(0, number(raw.total_hadiths)),
  }
}

export function toHadith(raw: ApiHadith): Hadith {
  const collection = text(raw.collection, 'unknown')
  const id = text(raw.id, `${collection}-${text(raw.hadithnumber)}`)
  return {
    id,
    collection,
    collectionName: text(raw.collection_name, collection),
    number: text(raw.hadithnumber) || id.split('-').at(-1) || '',
    arabic: text(raw.arabic),
    english: text(raw.english) || null,
    grade: text(raw.grade) || null,
  }
}

export function isKnownCollectionKey(key: string): boolean {
  return /^[a-z0-9]+$/.test(key) && FALLBACK_COLLECTIONS.some((item) => item.key === key)
}

/** Prefer the Arabic book name over the API's English collection name. */
export function collectionArabicName(key: string): string {
  return FALLBACK_COLLECTIONS.find((item) => item.key === key)?.arabicName ?? ''
}

function assertCollectionKey(key: string): string {
  const normalized = key.trim().toLowerCase()
  if (!isKnownCollectionKey(normalized)) throw new Error(`مجموعة غير معروفة: ${key}`)
  return normalized
}

/** Convert the API's English grade labels to the app's Arabic vocabulary. */
export function gradeLabel(grade: string | null): string | null {
  if (!grade) return null
  const value = grade.trim()
  const labels: [RegExp, string][] = [
    [/hasan\s*\/\s*sahih/i, 'حسن/صحيح'],
    [/sahih/i, 'صحيح'],
    [/hasan/i, 'حسن'],
    [/da['’]?if/i, 'ضعيف'],
    [/mawdu/i, 'موضوع'],
    [/various/i, 'متنوع'],
  ]
  for (const [pattern, label] of labels) {
    if (pattern.test(value)) return label
  }
  return value
}

/** A stable hadith number for "hadith of the day" (changes once per day). */
export function dailyHadithNumber(date: Date = new Date()): number {
  const year = date.getFullYear()
  const start = Date.UTC(year, 0, 1)
  const today = Date.UTC(year, date.getMonth(), date.getDate())
  const dayOfYear = Math.floor((today - start) / 86_400_000) + 1
  return (dayOfYear % BUKHARI_TOTAL) + 1
}

/** Fold diacritics and spelling variants so Arabic search works without tashkeel. */
function normalizeArabicText(value: string): string {
  return value
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئىي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Local, diacritic-insensitive filter used for Arabic queries and book search. */
export function filterHadithsLocally(hadiths: Hadith[], query: string): Hadith[] {
  const needle = normalizeArabicText(query)
  if (!needle) return hadiths
  return hadiths.filter((hadith) => {
    const haystack = normalizeArabicText(`${hadith.arabic} ${hadith.collectionName} ${hadith.number}`)
    return haystack.includes(needle) || hadith.english?.toLowerCase().includes(needle.toLowerCase())
  })
}

export async function getCollections(options: { fresh?: boolean } = {}): Promise<HadithCollection[]> {
  const cacheKey = 'collections'
  if (options.fresh) cache.delete(cacheKey)
  return cached(cacheKey, TTL.collections, async () => {
    const data = await fetchJson<{ collections?: ApiCollection[] }>('/collections')
    const list = (data.collections ?? []).map(toCollection).filter((item): item is HadithCollection => item !== null)
    if (!list.length) throw new Error('لم يتم العثور على مجموعات الأحاديث')
    return list
  })
}

export async function getCollectionPage(
  collection: string,
  page: number,
  limit = 20,
): Promise<HadithPage> {
  const key = assertCollectionKey(collection)
  const pageNumber = Math.max(1, Math.floor(page))
  const pageSize = Math.min(50, Math.max(1, Math.floor(limit)))
  return cached(`page:${key}:${pageNumber}:${pageSize}`, TTL.page, async () => {
    const data = await fetchJson<{
      hadiths?: ApiHadith[]
      total?: unknown
      total_pages?: unknown
    }>(`/${key}?page=${pageNumber}&limit=${pageSize}`)
    const items = (data.hadiths ?? []).map(toHadith)
    return {
      items,
      page: pageNumber,
      total: Math.max(0, number(data.total, items.length)),
      totalPages: Math.max(1, number(data.total_pages, 1)),
    }
  })
}

export async function getHadith(collection: string, hadithNumber: string): Promise<Hadith> {
  const key = assertCollectionKey(collection)
  const value = String(hadithNumber).trim()
  if (!value) throw new Error('رقم الحديث غير صالح')
  return cached(`hadith:${key}:${value}`, TTL.hadith, async () => {
    const data = await fetchJson<ApiHadith>(`/${key}/${encodeURIComponent(value)}`)
    return toHadith(data)
  })
}

export async function getRandomHadith(collection?: string): Promise<Hadith> {
  const key = collection ? assertCollectionKey(collection) : ''
  const query = key ? `?collection=${encodeURIComponent(key)}` : ''
  return toHadith(await fetchJson<ApiHadith>(`/random${query}`))
}

/**
 * The source currently searches English translation text only. Arabic queries
 * are handled locally by `filterHadithsLocally`.
 */
export async function searchHadiths(
  query: string,
  collection?: string,
  limit = 25,
): Promise<Hadith[]> {
  const needle = query.trim()
  if (!needle) return []
  const key = collection ? assertCollectionKey(collection) : ''
  const params = new URLSearchParams({ q: needle, limit: String(Math.min(100, Math.max(1, limit))) })
  if (key) params.set('collection', key)
  return cached(`search:${key}:${needle.toLowerCase()}:${limit}`, TTL.search, async () => {
    const data = await fetchJson<{ hadiths?: ApiHadith[] }>(`/search?${params.toString()}`)
    return (data.hadiths ?? []).map(toHadith)
  })
}
