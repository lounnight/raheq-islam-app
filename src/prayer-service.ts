import AsyncStorage from '@react-native-async-storage/async-storage'

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
export type PrayerLocation = { latitude: number; longitude: number; city: string; country: string; timezone: string; method: string; madhab: 'shafi' | 'hanafi' }
export type PrayerSettings = { location: PrayerLocation | null; hours12: boolean; methodOverride: string | null; madhabOverride: 'shafi' | 'hanafi' | null; countryCode?: string | null; latitudeOverride?: number | null; longitudeOverride?: number | null; utcOffsetOverride?: number | null }
export type PrayerTimes = Record<PrayerKey, number | null>

const KEY = 'raheq_mobile_prayer_settings'
const METHODS_URL = 'https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/prayer/methods.json'
const FALLBACK: PrayerSettings = { location: null, hours12: true, methodOverride: null, madhabOverride: null }
const labels: Record<PrayerKey, string> = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' }
export const PRAYER_KEYS: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']
export { labels as prayerLabels }

export async function loadPrayerSettings(): Promise<PrayerSettings> { try { const raw = await AsyncStorage.getItem(KEY); return raw ? { ...FALLBACK, ...JSON.parse(raw) } : FALLBACK } catch { return FALLBACK } }
export async function savePrayerSettings(settings: PrayerSettings) { await AsyncStorage.setItem(KEY, JSON.stringify(settings)) }
export async function loadMethods(): Promise<any> { try { const response = await fetch(METHODS_URL); if (response.ok) return response.json() } catch {} return { fallbackMethod: 'muslim_world_league', fallbackMadhab: 'shafi', methods: { muslim_world_league: { fajrAngle: 18, ishaAngle: 17 } } } }
export async function loadCountries(): Promise<any[]> { try { const response = await fetch('https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/prayer/countries.json'); const data = await response.json(); return Object.values(data.countries ?? {}) as any[] } catch { return [] } }

const r = (d: number) => d * Math.PI / 180
const sind = (d: number) => Math.sin(r(d)); const cosd = (d: number) => Math.cos(r(d)); const tand = (d: number) => Math.tan(r(d))
function sun(year: number, month: number, day: number) { let y = year; let m = month; if (m <= 2) { y--; m += 12 }; const a = Math.floor(y / 100); const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + 2 - a + Math.floor(a / 4) - 1524.5; const d = jd - 2451545; const ma = (357.529 + .98560028 * d) % 360; const ml = (280.459 + .98564736 * d) % 360; const el = (ml + 1.915 * sind(ma) + .02 * sind(2 * ma)) % 360; const ob = 23.439 - .00000036 * d; const dec = Math.asin(sind(ob) * sind(el)) * 180 / Math.PI; let ra = Math.atan2(cosd(ob) * sind(el), cosd(el)) * 180 / Math.PI; if (ra < 0) ra += 360; return { dec, eq: ml / 15 - ra / 15 } }
export function calculatePrayerTimes(date: Date, location: PrayerLocation, method: any, madhab: 'shafi' | 'hanafi'): PrayerTimes { const { dec, eq } = sun(date.getFullYear(), date.getMonth() + 1, date.getDate()); const offset = -date.getTimezoneOffset() / 60; const noon = 720 + offset * 60 - location.longitude * 4 - eq * 60; const angle = (alt: number) => { const c = (sind(alt) - sind(location.latitude) * sind(dec)) / (cosd(location.latitude) * cosd(dec)); return Math.abs(c) > 1 ? null : Math.acos(c) * 180 / Math.PI * 4 }; const rs = angle(-.833); const fajrA = angle(-method.fajrAngle); const ishaA = method.ishaAngle == null ? null : angle(-method.ishaAngle); const asr = angle(Math.atan(1 / (Math.abs(tand(location.latitude - dec)) + (madhab === 'hanafi' ? 2 : 1))) * 180 / Math.PI); const round = (n: number | null) => n == null ? null : Math.round(n); return { fajr: round(fajrA == null ? null : noon - fajrA), sunrise: round(rs == null ? null : noon - rs), dhuhr: Math.round(noon), asr: round(asr == null ? null : noon + asr), maghrib: round(rs == null ? null : noon + rs), isha: round(method.ishaMinutes != null ? (rs == null ? null : noon + rs + method.ishaMinutes) : (ishaA == null ? null : noon + ishaA)) } }
export function formatMinutes(minutes: number | null, hours12: boolean) { if (minutes == null) return '—'; const normalized = ((minutes % 1440) + 1440) % 1440; let h = Math.floor(normalized / 60); const m = normalized % 60; if (!hours12) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; const period = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${period}` }
export function minutesAt(date: Date) { return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60 }
