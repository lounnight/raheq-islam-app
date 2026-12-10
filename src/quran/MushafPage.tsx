/**
 * MushafPage – React Native port of the website's QuranPageRenderer.
 *
 * Uses normalized page-layout JSON (glyph per word) + QCF2 page fonts
 * to render a single Mushaf page exactly as the website does. Contiguous
 * words are grouped by verse so a tap or highlight covers the complete verse
 * without changing the glyph metrics.
 */

import { memo, useMemo } from 'react'
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import type { NormalizedPageLayout, NormalizedLine, NormalizedWord, SelectedVerse, SavedMap, NotesMap } from './types'
import { useQcfFont } from './fonts'
import { colorWithAlpha, quranMarkColors, useAppTheme } from '../theme'
import { Txt } from '../ui'
import { BasmalaSvg, BASMALA_ASPECT } from './BasmalaSvg'
import { SurahNameFrame } from './SurahNameFrame'
import { toArabicIndic } from './data'

// ------------------------------------------------------------------ layout constants
// Mirrors mushaf-layout.ts on the website
const PAGE_ASPECT_RATIO = 2.01
const PAGE_LINE_COUNT = 15
const PAGE_LINE_HEIGHT = 1.9
const PAGE_FONT_FACTOR = 5.7 // font size = factor * (page_width / 100)
const PAGE_INSET_X_PCT = 0.03 // horizontal inset per side (tightened to use more width)
const BASMALA_HEIGHT_EM = 1.35 // website: h-[1.35em]
const PAGE_INSET_TOP_PCT = 0.022 // top inset as % of page height
const PAGE_INSET_BOTTOM_PCT = 0.008 // bottom inset as % of page height

// ------------------------------------------------------------------ helpers

export type VerseRef = { surah: number; verse: number }

type VerseGroup = VerseRef & {
  key: string
  words: NormalizedWord[]
}

function verseKey(surah: number, verse: number): string {
  return `${surah}:${verse}`
}

function isVerseSelected(surah: number, verse: number, sel: SelectedVerse | null): boolean {
  if (!sel) return false
  const after = surah > sel.startSurah || (surah === sel.startSurah && verse >= sel.startVerse)
  const before = surah < sel.endSurah || (surah === sel.endSurah && verse <= sel.endVerse)
  return after && before
}

function isReciting(surah: number, verse: number, reciting: VerseRef | null): boolean {
  return !!reciting && reciting.surah === surah && reciting.verse === verse
}

function sameVerseRef(a: VerseRef | null, b: VerseRef | null): boolean {
  return a?.surah === b?.surah && a?.verse === b?.verse
}

function sameSelection(a: SelectedVerse | null, b: SelectedVerse | null): boolean {
  return a?.startSurah === b?.startSurah
    && a?.startVerse === b?.startVerse
    && a?.endSurah === b?.endSurah
    && a?.endVerse === b?.endVerse
}

/** Group adjacent words that belong to the same ayah on a single page line. */
function groupWordsByVerse(words: NormalizedWord[]): VerseGroup[] {
  const groups: VerseGroup[] = []
  for (const word of words) {
    const key = verseKey(word.surah, word.verse)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.words.push(word)
      continue
    }
    groups.push({ key, surah: word.surah, verse: word.verse, words: [word] })
  }
  return groups
}

type PreparedLine = {
  line: NormalizedLine
  groups: VerseGroup[] | null
}

const preparedPages = new Map<number, PreparedLine[]>()

/**
 * Verse grouping is purely derived from the cached layout. Building it once per
 * page keeps native ticks from regrouping every word on every ayah change.
 */
function getPreparedLines(page: number, layout: NormalizedPageLayout): PreparedLine[] {
  const cached = preparedPages.get(page)
  if (cached) return cached
  const prepared = layout.lines.map((line) => ({
    line,
    groups: line.type === 'text' || line.type === 'basmala'
      ? groupWordsByVerse(line.words ?? [])
      : null,
  }))
  preparedPages.set(page, prepared)
  return prepared
}

/**
 * Fit the largest Madinah page into the available window while preserving
 * the original aspect ratio (1 : 1.4142). The page is scaled uniformly so
 * that it fits entirely within maxWidth × maxHeight. Whichever dimension
 * is the limiting one determines the size; the other dimension may have
 * unused space (the page is centered within it).
 *
 * Returns the rendered page size and the content scale applied to the
 * canonical width-based metrics.
 */
function fitMushafPage(maxWidth: number, maxHeight: number) {
  const width = Math.max(1, maxWidth)
  const height = Math.max(1, maxHeight)

  // Width-constrained: page uses full width, height follows aspect ratio.
  const heightAtFullWidth = width * PAGE_ASPECT_RATIO
  if (heightAtFullWidth <= height) {
    return { pageWidth: width, pageHeight: heightAtFullWidth, contentScale: 1 }
  }

  // Height-constrained: page uses full height, width follows aspect ratio.
  const pageWidth = height / PAGE_ASPECT_RATIO
  const pageHeight = height
  return { pageWidth, pageHeight, contentScale: pageWidth / width }
}

// ------------------------------------------------------------------ subcomponents

type VerseProps = {
  group: VerseGroup
  fontFamily: string
  fontSize: number
  lineHeight: number
  selected: boolean
  reciting: boolean
  selectionBg: string
  recitingBg: string
  recitingUnderline: string
  textColor: string
  bookmarkColor: string
  noteColor: string
  saved: SavedMap
  notes: NotesMap
  onVersePressIn?: (surah: number, verse: number) => void
  onVersePressOut?: (surah: number, verse: number) => void
  onVerseLongPress?: (surah: number, verse: number) => void
}

function MushafVerse({
  group,
  fontFamily,
  fontSize,
  lineHeight,
  selected,
  reciting,
  selectionBg,
  recitingBg,
  recitingUnderline,
  textColor,
  bookmarkColor,
  noteColor,
  saved,
  notes,
  onVersePressIn,
  onVersePressOut,
  onVerseLongPress,
}: VerseProps) {
  const bookmarked = !!saved[group.key]
  const hasNote = !!notes[group.key]?.length
  // Bookmarks and notes are text colours only. Manual selection and recitation
  // are separate backgrounds, and recitation also gets an underline so it stays
  // distinguishable even when the two overlap.
  const verseTextColor = bookmarked ? bookmarkColor : hasNote ? noteColor : textColor
  const backgroundColor = reciting ? recitingBg : selected ? selectionBg : 'transparent'

  return (
    <Text
      allowFontScaling={false}
      onPressIn={onVersePressIn ? () => onVersePressIn(group.surah, group.verse) : undefined}
      onPressOut={onVersePressOut ? () => onVersePressOut(group.surah, group.verse) : undefined}
      onLongPress={onVerseLongPress ? () => onVerseLongPress(group.surah, group.verse) : undefined}
      accessibilityLabel={`سورة ${group.surah} الآية ${group.verse}`}
      accessibilityState={{ selected: selected || reciting }}
      style={{
        fontFamily,
        fontSize,
        lineHeight,
        color: verseTextColor,
        backgroundColor,
        borderBottomWidth: reciting ? 2 : 0,
        borderBottomColor: recitingUnderline,
      }}
    >
      {group.words.map((word) => (
        <Text key={word.location} allowFontScaling={false}>
          {word.glyph + (word.marker ?? '')}
        </Text>
      ))}
    </Text>
  )
}

type LineProps = {
  line: NormalizedLine
  groups: VerseGroup[] | null
  fontFamily: string
  fontSize: number
  lineHeight: number
  selection: SelectedVerse | null
  reciting: VerseRef | null
  selectionBg: string
  recitingBg: string
  recitingUnderline: string
  textColor: string
  bookmarkColor: string
  noteColor: string
  surahNameColor: string
  frameColor: string
  saved: SavedMap
  notes: NotesMap
  onVersePressIn?: (surah: number, verse: number) => void
  onVersePressOut?: (surah: number, verse: number) => void
  onVerseLongPress?: (surah: number, verse: number) => void
}

const MushafLine = memo(function MushafLine({
  line,
  groups,
  fontFamily,
  fontSize,
  lineHeight,
  selection,
  reciting,
  selectionBg,
  recitingBg,
  recitingUnderline,
  textColor,
  bookmarkColor,
  noteColor,
  surahNameColor,
  frameColor,
  saved,
  notes,
  onVersePressIn,
  onVersePressOut,
  onVerseLongPress,
}: LineProps) {
  if (line.type === 'surah-header') {
    return (
      <View style={{ height: lineHeight, alignItems: 'center', justifyContent: 'center' }}>
        <SurahNameFrame
          name={line.surahName}
          width={fontSize * 17}
          height={fontSize * 1.8}
          fontSize={fontSize * 0.9}
          color={frameColor}
          textColor={surahNameColor}
        />
      </View>
    )
  }

  if (line.type === 'basmala') {
    // Layout basmala lines ship with an empty words array — render the original SVG.
    if (!line.words || line.words.length === 0) {
      const basmalaHeight = fontSize * BASMALA_HEIGHT_EM
      const basmalaWidth = basmalaHeight * BASMALA_ASPECT
      return (
        <View style={{ alignItems: 'center', justifyContent: 'center', height: lineHeight }}>
          <BasmalaSvg width={basmalaWidth} height={basmalaHeight} color={textColor} />
        </View>
      )
    }
    // Fall through to render words
  }

  if (line.type === 'text' || line.type === 'basmala') {
    return (
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          width: '100%',
          height: lineHeight,
          fontFamily,
          fontSize,
          lineHeight,
          includeFontPadding: false,
          textAlign: 'center',
          textAlignVertical: 'center',
          writingDirection: 'rtl',
          color: textColor,
          flexShrink: 0,
        }}
      >
        {(groups ?? []).map((group) => (
          <MushafVerse
            key={group.key}
            group={group}
            fontFamily={fontFamily}
            fontSize={fontSize}
            lineHeight={lineHeight}
            selected={isVerseSelected(group.surah, group.verse, selection)}
            reciting={isReciting(group.surah, group.verse, reciting)}
            selectionBg={selectionBg}
            recitingBg={recitingBg}
            recitingUnderline={recitingUnderline}
            bookmarkColor={bookmarkColor}
            noteColor={noteColor}
            saved={saved}
            notes={notes}
            textColor={textColor}
            onVersePressIn={onVersePressIn}
            onVersePressOut={onVersePressOut}
            onVerseLongPress={onVerseLongPress}
          />
        ))}
      </Text>
    )
  }

  return null
}, (previous, next) => (
  previous.line === next.line
  && previous.groups === next.groups
  && sameSelection(previous.selection, next.selection)
  && sameVerseRef(previous.reciting, next.reciting)
  && previous.fontFamily === next.fontFamily
  && previous.fontSize === next.fontSize
  && previous.lineHeight === next.lineHeight
  && previous.selectionBg === next.selectionBg
  && previous.recitingBg === next.recitingBg
  && previous.recitingUnderline === next.recitingUnderline
  && previous.textColor === next.textColor
  && previous.bookmarkColor === next.bookmarkColor
  && previous.noteColor === next.noteColor
  && previous.surahNameColor === next.surahNameColor
  && previous.frameColor === next.frameColor
  && previous.saved === next.saved
  && previous.notes === next.notes
  && previous.onVersePressIn === next.onVersePressIn
  && previous.onVersePressOut === next.onVersePressOut
  && previous.onVerseLongPress === next.onVerseLongPress
))

// ------------------------------------------------------------------ main component

export type MushafPageProps = {
  page: number
  layout: NormalizedPageLayout | null
  loadingLayout?: boolean
  selection?: SelectedVerse | null
  reciting?: VerseRef | null
  saved: SavedMap
  notes: NotesMap
  style?: StyleProp<ViewStyle>
  availableWidth?: number
  availableHeight?: number
  onVersePressIn?: (surah: number, verse: number) => void
  onVersePressOut?: (surah: number, verse: number) => void
  onVerseLongPress?: (surah: number, verse: number) => void
  onPageNumberPress?: () => void
}

export function MushafPage({
  page,
  layout,
  loadingLayout = false,
  selection = null,
  reciting = null,
  saved,
  notes,
  style,
  availableWidth,
  availableHeight,
  onVersePressIn,
  onVersePressOut,
  onVerseLongPress,
  onPageNumberPress,
}: MushafPageProps) {
  const { colors, theme } = useAppTheme()
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const { fontFamily, status: fontStatus } = useQcfFont(page)

  const maxWidth = availableWidth ?? screenWidth
  const maxHeight = availableHeight ?? screenHeight
  const { pageWidth, pageHeight } = fitMushafPage(maxWidth, maxHeight)

  const insetX = pageWidth * PAGE_INSET_X_PCT
  // Scale glyphs with page width (website: 4.8cqw). Full-width phones get the largest readable size.
  const fontSize = PAGE_FONT_FACTOR * (pageWidth / 100)
  const footerHeight = Math.max(22, fontSize * 1.05)

  // Reserve top/bottom padding, then distribute remaining height across 15 Madinah line slots.
  const insetTop = Math.max(fontSize * 0.3, pageHeight * PAGE_INSET_TOP_PCT)
  const insetBottom = Math.max(4, pageHeight * PAGE_INSET_BOTTOM_PCT)
  const textAreaHeight = Math.max(1, pageHeight - insetTop - insetBottom - footerHeight)
  const naturalLineHeight = fontSize * PAGE_LINE_HEIGHT
  const slotHeight = textAreaHeight / PAGE_LINE_COUNT
  // Prefer filling the canvas; never compress below QCF2's 1.9 metric (would collide glyphs).
  const lineHeight = Math.max(naturalLineHeight, Math.min(slotHeight, fontSize * 2.12))

  const isLoading = loadingLayout || fontStatus === 'loading'
  const isError = fontStatus === 'error'
  // Manual selection keeps the neutral highlight; recitation uses its own teal
  // background/underline. Bookmarks and notes only change text colour.
  const selectionBg = colorWithAlpha(colors.primary, 0.18)
  const recitingColor = quranMarkColors.reciting[theme]
  const recitingBg = colorWithAlpha(recitingColor, 0.26)
  const recitingUnderline = recitingColor
  const bookmarkColor = quranMarkColors.bookmark[theme]
  const noteColor = quranMarkColors.note[theme]
  const frameColor = colors.primary
  const preparedLines = useMemo(
    () => layout ? getPreparedLines(page, layout) : [],
    [layout, page],
  )

  return (
    <View
      style={[
        {
          width: pageWidth,
          height: pageHeight,
          alignSelf: 'center',
          backgroundColor: colors.background,
        },
        style,
      ]}
    >
      <View
        style={{
          flex: 1,
          paddingHorizontal: insetX,
          paddingTop: insetTop,
          paddingBottom: insetBottom,
        }}
      >
        {isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color={colors.mutedForeground} />
          </View>
        ) : isError ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Txt size="sm" color={colors.destructive} align="center">
              تعذّر تحميل خط الصفحة القرآنية
            </Txt>
          </View>
        ) : layout === null ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Txt size="sm" color={colors.destructive} align="center">
              تعذّر تحميل بنية الصفحة
            </Txt>
          </View>
        ) : (
          <View style={{ width: '100%' }}>
            {preparedLines.map(({ line, groups }) => (
              <MushafLine
                key={line.line}
                line={line}
                groups={groups}
                fontFamily={fontFamily}
                fontSize={fontSize}
                lineHeight={lineHeight}
                selection={selection}
                reciting={reciting}
                selectionBg={selectionBg}
                recitingBg={recitingBg}
                recitingUnderline={recitingUnderline}
                bookmarkColor={bookmarkColor}
                noteColor={noteColor}
                saved={saved}
                notes={notes}
                textColor={colors.foreground}
                surahNameColor={colors.foreground}
                frameColor={frameColor}
                onVersePressIn={onVersePressIn}
                onVersePressOut={onVersePressOut}
                onVerseLongPress={onVerseLongPress}
              />
            ))}
          </View>
        )}
      </View>

      {/* Page number at the bottom — mirrors website MushafFooter */}
      <Pressable
        onPress={onPageNumberPress}
        hitSlop={10}
        accessibilityLabel="الانتقال إلى صفحة أو سورة"
        style={{
          height: footerHeight,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Txt
          allowFontScaling={false}
          style={{
            fontFamily: 'Cairo_600SemiBold',
            fontSize: Math.max(12, fontSize * 0.85),
            color: colors.mutedForeground,
          }}
        >
          {toArabicIndic(page)}
        </Txt>
      </Pressable>
    </View>
  )
}
