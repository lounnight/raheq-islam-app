// Quran types for the mobile app.
// Schema mirrors the normalized page-layout JSON in raheq-data.

export type MushafLocation = string // "surah:verse:word"

export type NormalizedWord = {
  location: MushafLocation
  surah: number
  verse: number
  word: number
  position: number
  glyph: string         // QCF2 glyph character
  kind: 'word' | 'marker'
  endOfVerse: boolean
  marker: string | null // verse-end glyph (circled ayah number)
  page: number
  line: number
  geometry: null
}

export type NormalizedLine =
  | {
      line: number
      type: 'surah-header'
      surah: number
      surahName: string
      words: []
    }
  | {
      line: number
      type: 'basmala'
      surah: null
      words: NormalizedWord[]
    }
  | {
      line: number
      type: 'text'
      surah: null
      words: NormalizedWord[]
    }

export type NormalizedPageLayout = {
  page: number
  linesPerPage: number
  lines: NormalizedLine[]
}

export type SurahMeta = {
  number: number
  name: string
  englishName: string
  englishNameTranslation: string
  numberOfAyahs: number
  revelationType: 'Meccan' | 'Medinan'
  startPage?: number
}

export type PageDataMeta = {
  surah: number
  start: number
  end: number
}

export type JuzMeta = {
  id: number
  surahs: number[]
  verses: Record<string, [number, number]>
}

export type QuarterMeta = {
  surah: number
  ayah: number
}

/** One quarter (ربع) of a hizb, with its computed 1-based hizb number. */
export type HizbMeta = {
  hizb: number
  quarter: number
  surah: number
  ayah: number
}

export type QuranVerseText = {
  surah_number: number
  verse_number: number
  content: string
}

export type QcfFontStatus = 'loading' | 'ready' | 'error'

export type VerseKey = `${number}:${number}` // "surah:verse"

export type SavedMap = Record<string, boolean>
export type NotesMap = Record<string, string>

export type SelectedVerse = {
  startSurah: number
  startVerse: number
  endSurah: number
  endVerse: number
}
