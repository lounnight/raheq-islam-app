// Hijri <-> Gregorian helpers.
// Uses the Umm al-Qura calendar through Intl when the runtime supports it,
// and falls back to the arithmetical (tabular) Islamic calendar otherwise.

export const HIJRI_MONTHS = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
]

export const GREGORIAN_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
]

// Sunday first
export const WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const WEEK_DAYS_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']

export const HIJRI_YEAR_RANGE = { min: 1300, max: 1600 }
export const GREGORIAN_YEAR_RANGE = { min: 1882, max: 2174 }

export type YMD = { year: number; month: number; day: number } // month is 1-based

/**
 * The UI displays numbers with Western numerals (1234567890), even inside
 * Arabic text. This also normalizes Arabic-Indic (٠-٩) and Persian (۰-۹)
 * digits typed by the user before parsing.
 */
export function toWesternDigits(value: number | string): string {
  return String(value)
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
}

// ---------- Julian day helpers ----------

const UNIX_EPOCH_JDN = 2440588
const DAY_MS = 86400000

export function gregorianToJdn({ year, month, day }: YMD): number {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(0, 0, 0, 0)
  return Math.round(date.getTime() / DAY_MS) + UNIX_EPOCH_JDN
}

export function jdnToGregorian(jdn: number): YMD {
  const date = new Date((jdn - UNIX_EPOCH_JDN) * DAY_MS)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

/** 0 = Sunday ... 6 = Saturday */
export function jdnWeekday(jdn: number): number {
  return (jdn + 1) % 7
}

// ---------- Arithmetical (tabular) Islamic calendar ----------

function tabularHijriToJdn({ year, month, day }: YMD): number {
  return day + Math.ceil(29.5 * (month - 1)) + (year - 1) * 354 + Math.floor((3 + 11 * year) / 30) + 1948439
}

function tabularJdnToHijri(jdn: number): YMD {
  const year = Math.floor((30 * (jdn - 1948440) + 10646) / 10631)
  const month = Math.min(12, Math.ceil((jdn - (29 + tabularHijriToJdn({ year, month: 1, day: 1 }))) / 29.5) + 1)
  const day = jdn - tabularHijriToJdn({ year, month, day: 1 }) + 1
  return { year, month, day }
}

// ---------- Umm al-Qura through Intl (when available) ----------

let umalquraFormatter: Intl.DateTimeFormat | null | undefined

function getUmalquraFormatter(): Intl.DateTimeFormat | null {
  if (umalquraFormatter !== undefined) return umalquraFormatter
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const calendar = formatter.resolvedOptions().calendar
    // Sanity check: 1 Muharram 1447 should be 26 June 2025 in Umm al-Qura.
    const probe = readParts(formatter, Date.UTC(2025, 5, 26, 12))
    umalquraFormatter =
      typeof calendar === 'string' && calendar.startsWith('islamic') && probe && probe.year === 1447 ? formatter : null
  } catch {
    umalquraFormatter = null
  }
  return umalquraFormatter
}

function readParts(formatter: Intl.DateTimeFormat, ms: number): YMD | null {
  try {
    const parts = formatter.formatToParts(new Date(ms))
    const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value.replace(/\D/g, ''))
    const year = pick('year')
    const month = pick('month')
    const day = pick('day')
    if (!year || !month || !day) return null
    return { year, month, day }
  } catch {
    return null
  }
}

export function usesUmmAlQura(): boolean {
  return getUmalquraFormatter() !== null
}

// ---------- Public conversions ----------

export function jdnToHijri(jdn: number): YMD {
  const formatter = getUmalquraFormatter()
  if (formatter) {
    const parts = readParts(formatter, (jdn - UNIX_EPOCH_JDN) * DAY_MS + DAY_MS / 2)
    if (parts) return parts
  }
  return tabularJdnToHijri(jdn)
}

/** Returns null when the Hijri date does not exist (e.g. day 30 in a 29-day month). */
export function hijriToJdn(target: YMD): number | null {
  const approx = tabularHijriToJdn(target)
  for (let offset = -3; offset <= 3; offset++) {
    const candidate = approx + offset
    const converted = jdnToHijri(candidate)
    if (converted.year === target.year && converted.month === target.month && converted.day === target.day) {
      return candidate
    }
  }
  return null
}

export function gregorianToHijri(date: YMD): YMD {
  return jdnToHijri(gregorianToJdn(date))
}

export function hijriToGregorian(date: YMD): YMD | null {
  const jdn = hijriToJdn(date)
  return jdn === null ? null : jdnToGregorian(jdn)
}

export function hijriMonthLength(year: number, month: number): number {
  const start = hijriToJdn({ year, month, day: 1 })
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1
  const next = hijriToJdn({ year: nextYear, month: nextMonth, day: 1 })
  if (start === null || next === null) return 30
  return next - start
}

export function isValidGregorian({ year, month, day }: YMD): boolean {
  if (month < 1 || month > 12 || day < 1) return false
  const check = jdnToGregorian(gregorianToJdn({ year, month, day }))
  return check.year === year && check.month === month && check.day === day
}

export function isValidHijri(date: YMD): boolean {
  if (date.month < 1 || date.month > 12 || date.day < 1 || date.day > 30) return false
  return hijriToJdn(date) !== null
}

export function todayGregorian(): YMD {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
}

export function formatGregorian({ year, month, day }: YMD): string {
  return `${toWesternDigits(day)} ${GREGORIAN_MONTHS[month - 1]} ${toWesternDigits(year)} م`
}

export function formatHijri({ year, month, day }: YMD): string {
  return `${toWesternDigits(day)} ${HIJRI_MONTHS[month - 1]} ${toWesternDigits(year)} هـ`
}

/** Gregorian months covered by a Hijri month, e.g. "أكتوبر – نوفمبر 2026". */
export function gregorianSpanOfHijriMonth(year: number, month: number): string {
  const startJdn = hijriToJdn({ year, month, day: 1 })
  if (startJdn === null) return ''
  const start = jdnToGregorian(startJdn)
  const end = jdnToGregorian(startJdn + hijriMonthLength(year, month) - 1)
  if (start.year === end.year && start.month === end.month) {
    return `${GREGORIAN_MONTHS[start.month - 1]} ${toWesternDigits(start.year)}`
  }
  if (start.year === end.year) {
    return `${GREGORIAN_MONTHS[start.month - 1]} – ${GREGORIAN_MONTHS[end.month - 1]} ${toWesternDigits(start.year)}`
  }
  return `${GREGORIAN_MONTHS[start.month - 1]} ${toWesternDigits(start.year)} – ${GREGORIAN_MONTHS[end.month - 1]} ${toWesternDigits(end.year)}`
}