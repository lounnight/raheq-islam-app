/**
 * Quran screen – redesigned with:
 *  - Tabs: سورة / الأحزاب / الأجزاء
 *  - Bookmark and note shortcuts with counts
 *  - One search covering surahs, juz, hizb quarters, verses and note text
 *  - Persistent bookmarks and notes
 *  - Navigation to full-screen reader
 *  - Shared verse action sheet with Tafsir, audio, copy and multi-selection
 */

import {
  Bookmark,
  BookOpen,
  ChevronRight,
  Filter,
  MessageSquarePlus,
  Search,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'

import { AppShell } from '../src/app-shell'
import { SurahSelectionSheet } from '../src/quran/SurahSelectionSheet'
import { VerseActionSheet } from '../src/quran/VerseActionSheet'
import { NoteDialog } from '../src/quran/NoteDialog'
import { QuranAudioPlayer } from '../src/quran/QuranAudioPlayer'
import {
  buildHizbList,
  buildJuzPageMap,
  buildNormalizedVerseIndex,
  buildSurahPageMap,
  fetchJuz,
  fetchPageData,
  fetchQuarters,
  fetchQuranText,
  fetchSurahs,
  pageForVerse,
  TOTAL_PAGES,
} from '../src/quran/data'
import {
  countSearchResults,
  searchQuran,
  type HizbSearchResult,
  type JuzSearchResult,
  type SurahSearchResult,
  type VerseSearchResult,
} from '../src/quran/quran-search'
import { dismissPlayer, playSurah, usePlayerVisible, useQuranAudio } from '../src/quran/audio'
import {
  getLastPage,
  saveNote,
  setLastPage,
  toggleBookmark,
  useNotesMap,
  useSavedMap,
  verseKey,
} from '../src/quran/storage'
import type {
  HizbMeta,
  JuzMeta,
  PageDataMeta,
  QuarterMeta,
  QuranVerseText,
  SurahMeta,
} from '../src/quran/types'
import { colorWithAlpha, font, quranMarkColors, radius, useAppTheme } from '../src/theme'
import { Txt } from '../src/ui'

type TabId = 'surah' | 'hizb' | 'juz' | 'saved' | 'notes'
type VerseLocation = { surah: number; verse: number }

type SearchItem =
  | { type: 'surah'; data: SurahSearchResult }
  | { type: 'juz'; data: JuzSearchResult }
  | { type: 'hizb'; data: HizbSearchResult }
  | { type: 'verse'; data: VerseSearchResult }

type SearchSection = { title: string; data: SearchItem[] }

const TABS: { id: TabId; label: string }[] = [
  { id: 'surah', label: 'سورة' },
  { id: 'hizb',  label: 'الأحزاب' },
  { id: 'juz',   label: 'الأجزاء' },
]

function isBefore(a: VerseLocation, b: VerseLocation): boolean {
  return a.surah < b.surah || (a.surah === b.surah && a.verse <= b.verse)
}

function normalizeRange(a: VerseLocation, b: VerseLocation) {
  return isBefore(a, b)
    ? { startSurah: a.surah, startVerse: a.verse, endSurah: b.surah, endVerse: b.verse }
    : { startSurah: b.surah, startVerse: b.verse, endSurah: a.surah, endVerse: a.verse }
}

function versesInRange(verses: QuranVerseText[], range: ReturnType<typeof normalizeRange>): QuranVerseText[] {
  return verses.filter((verse) => {
    const after = verse.surah_number > range.startSurah
      || (verse.surah_number === range.startSurah && verse.verse_number >= range.startVerse)
    const before = verse.surah_number < range.endSurah
      || (verse.surah_number === range.endSurah && verse.verse_number <= range.endVerse)
    return after && before
  })
}

// ------------------------------------------------------------------ surah card

function SurahCard({
  surah,
  colors,
  onPress,
}: {
  surah: SurahMeta
  colors: ReturnType<typeof useAppTheme>['colors']
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 14,
        marginBottom: 6,
        borderRadius: radius.lg,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: colorWithAlpha(colors.primary, 0.1),
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Txt size="xs" weight="semibold" color={colors.primary} align="center">{surah.number}</Txt>
        </View>
        <View>
          <Txt weight="semibold" family="amiri">سورة {surah.name}</Txt>
          <Txt size="xs" color={colors.mutedForeground}>
            {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {surah.numberOfAyahs} آيات
          </Txt>
        </View>
      </View>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  )
}

// ------------------------------------------------------------------ juz card

function NavCard({
  title,
  subtitle,
  colors,
  onPress,
}: {
  title: string
  subtitle: string
  colors: ReturnType<typeof useAppTheme>['colors']
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 14,
        marginBottom: 6,
        borderRadius: radius.lg,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View>
        <Txt weight="semibold">{title}</Txt>
        <Txt size="xs" color={colors.mutedForeground}>{subtitle}</Txt>
      </View>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  )
}

// ------------------------------------------------------------------ saved / notes shortcut

function QuickAccessButton({
  icon,
  label,
  count,
  color,
  colors,
  onPress,
}: {
  icon: ReactNode
  label: string
  count: number
  color: string
  colors: ReturnType<typeof useAppTheme>['colors']
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${label} (${count})`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.full,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: colorWithAlpha(color, 0.14),
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {icon}
      </View>
      <Txt size="xs" weight="semibold">{label}</Txt>
      <View style={{
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        paddingHorizontal: 5,
        backgroundColor: colors.secondary,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <Txt size="xs" weight="semibold" color={color} align="center">{count}</Txt>
      </View>
    </Pressable>
  )
}

// ------------------------------------------------------------------ verse card

function VerseCard({
  verse,
  surahName,
  colors,
  bookmarkColor,
  noteColor,
  recitingColor,
  saved,
  noted,
  selected,
  reciting,
  onPressIn,
  onPressOut,
  onLongPress,
}: {
  verse: QuranVerseText
  surahName: string
  colors: ReturnType<typeof useAppTheme>['colors']
  bookmarkColor: string
  noteColor: string
  recitingColor: string
  saved: boolean
  noted: boolean
  selected: boolean
  reciting: boolean
  onPressIn: () => void
  onPressOut: () => void
  onLongPress: () => void
}) {
  return (
    <Pressable
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={({ pressed }) => ({
        padding: 14,
        marginBottom: 6,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: noted
          ? noteColor
          : saved
            ? bookmarkColor
            : reciting
              ? recitingColor
              : selected
                ? colors.primary
                : colors.border,
        backgroundColor: reciting
          ? colorWithAlpha(recitingColor, 0.12)
          : selected
            ? colorWithAlpha(colors.primary, 0.1)
            : colors.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Txt family="amiri" size="lg" lh={36}>
        {verse.content}{' '}
        <Txt family="amiri" size="sm" color={colors.primary}>﴿{verse.verse_number}﴾</Txt>
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
        <Txt size="xs" color={colors.mutedForeground}>
          سورة {surahName} · الآية {verse.verse_number}
        </Txt>
        {noted ? (
          <View style={{
            backgroundColor: colorWithAlpha(noteColor, 0.12),
            borderRadius: radius.sm,
            paddingHorizontal: 6,
            paddingVertical: 2,
            borderWidth: 1,
            borderColor: noteColor,
          }}>
            <Txt size="xs" weight="semibold" color={noteColor}>ملاحظة</Txt>
          </View>
        ) : null}
        {saved && !noted ? (
          <View style={{
            backgroundColor: colorWithAlpha(bookmarkColor, 0.12),
            borderRadius: radius.sm,
            paddingHorizontal: 6,
            paddingVertical: 2,
            borderWidth: 1,
            borderColor: bookmarkColor,
          }}>
            <Txt size="xs" weight="semibold" color={bookmarkColor}>محفوظة</Txt>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

// ------------------------------------------------------------------ main screen

export default function QuranScreen() {
  const { colors, theme } = useAppTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const [surahs, setSurahs] = useState<SurahMeta[]>([])
  const [juzList, setJuzList] = useState<JuzMeta[]>([])
  const [verses, setVerses] = useState<QuranVerseText[]>([])
  const [pageData, setPageData] = useState<PageDataMeta[]>([])
  const [quarters, setQuarters] = useState<QuarterMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<TabId>('surah')
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetVerses, setSheetVerses] = useState<QuranVerseText[]>([])
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDialogKey, setNoteDialogKey] = useState(0)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectionAnchor, setSelectionAnchor] = useState<VerseLocation | null>(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [surahSheetOpen, setSurahSheetOpen] = useState(false)
  const [lastPage, setLastPageState] = useState(1)
  const longPressHandled = useRef(false)

  const saved = useSavedMap()
  const notes = useNotesMap()
  const audio = useQuranAudio()
  const playerShown = usePlayerVisible()

  const surahPageMap = useMemo(() => buildSurahPageMap(pageData), [pageData])
  const juzPageMap = useMemo(() => buildJuzPageMap(juzList, pageData), [juzList, pageData])
  const hizbList = useMemo<HizbMeta[]>(() => buildHizbList(quarters), [quarters])

  useEffect(() => {
    void Promise.all([
      fetchSurahs(), fetchJuz(), fetchQuarters(), fetchPageData(), fetchQuranText(), getLastPage(),
    ]).then(([s, j, q, pd, v, lp]) => {
      setSurahs(s)
      setJuzList(j)
      setQuarters(q)
      setPageData(pd)
      setVerses(v)
      setLastPageState(lp)
    }).catch(() => {
      Alert.alert('خطأ', 'تعذّر تحميل بيانات القرآن. تحقق من الاتصال بالإنترنت.')
    }).finally(() => setLoading(false))
  }, [])

  const openReader = useCallback((page: number) => {
    const p = Math.max(1, Math.min(TOTAL_PAGES, page))
    void setLastPage(p)
    router.push(`/quran-reader?page=${p}`)
  }, [router])

  const continueReading = useCallback(() => openReader(lastPage), [lastPage, openReader])

  const selectTab = useCallback((next: TabId) => {
    setQuery('')
    setTab(next)
  }, [])

  const surahName = useCallback((surahNum: number): string => {
    return surahs.find((item) => item.number === surahNum)?.name ?? String(surahNum)
  }, [surahs])

  const searchIndex = useMemo(() => buildNormalizedVerseIndex(verses), [verses])
  const searchResults = useMemo(() => searchQuran({
    query,
    surahs,
    juz: juzList,
    hizbs: hizbList,
    pageData,
    surahPageMap,
    juzPageMap,
    index: searchIndex,
    notes,
  }), [query, surahs, juzList, hizbList, pageData, surahPageMap, juzPageMap, searchIndex, notes])

  const showingSearch = query.trim().length > 0
  const resultCount = countSearchResults(searchResults)
  const searchSections = useMemo<SearchSection[]>(() => {
    if (!showingSearch) return []
    const sections: SearchSection[] = []
    if (searchResults.surahs.length) {
      sections.push({ title: 'السور', data: searchResults.surahs.map((data) => ({ type: 'surah' as const, data })) })
    }
    if (searchResults.hizbs.length) {
      sections.push({ title: 'الأحزاب', data: searchResults.hizbs.map((data) => ({ type: 'hizb' as const, data })) })
    }
    if (searchResults.juz.length) {
      sections.push({ title: 'الأجزاء', data: searchResults.juz.map((data) => ({ type: 'juz' as const, data })) })
    }
    if (searchResults.verses.length) {
      sections.push({ title: 'الآيات', data: searchResults.verses.map((data) => ({ type: 'verse' as const, data })) })
    }
    return sections
  }, [showingSearch, searchResults])

  const savedVerses = useMemo(
    () => verses.filter((verse) => saved[verseKey(verse.surah_number, verse.verse_number)]),
    [verses, saved],
  )
  const notedVerses = useMemo(
    () => verses.filter((verse) => notes[verseKey(verse.surah_number, verse.verse_number)]),
    [verses, notes],
  )
  const selectedKeys = useMemo(
    () => new Set(sheetVerses.map((verse) => verseKey(verse.surah_number, verse.verse_number))),
    [sheetVerses],
  )
  // Recitation has its own highlight colour and stays visible while paused.
  const recitingKey = audio.surah && audio.activeAyah
    ? verseKey(audio.surah, audio.activeAyah)
    : null

  const openVerse = useCallback((verse: QuranVerseText, openSheet = false) => {
    const location = { surah: verse.surah_number, verse: verse.verse_number }
    if (selectionMode && selectionAnchor) {
      const range = normalizeRange(selectionAnchor, location)
      const selected = versesInRange(verses, range)
      setSheetVerses(selected.length ? selected : [verse])
    } else {
      setSheetVerses([verse])
    }
    if (openSheet) setSheetOpen(true)
  }, [selectionAnchor, selectionMode, verses])

  const onVersePressIn = useCallback((verse: QuranVerseText) => {
    if (sheetOpen) return
    longPressHandled.current = false
    openVerse(verse, false)
  }, [openVerse, sheetOpen])

  const onVersePressOut = useCallback(() => {
    if (longPressHandled.current || sheetOpen || selectionMode) return
    setSheetVerses([])
  }, [selectionMode, sheetOpen])

  const onVerseLongPress = useCallback((verse: QuranVerseText) => {
    longPressHandled.current = true
    openVerse(verse, true)
  }, [openVerse])

  const finishSelection = useCallback((openActions = false) => {
    longPressHandled.current = false
    setSelectionMode(false)
    setSelectionAnchor(null)
    setSheetVerses([])
    setSheetOpen(openActions)
  }, [])

  const handleToggleSelectionMode = useCallback(() => {
    if (selectionMode) {
      // "إنهاء التحديد" must remove the selection highlight too.
      finishSelection(false)
      return
    }
    const first = sheetVerses[0]
    if (first) setSelectionAnchor({ surah: first.surah_number, verse: first.verse_number })
    setSelectionMode(true)
    setSheetOpen(false)
  }, [finishSelection, selectionMode, sheetVerses])

  const handleToggleBookmark = useCallback(() => {
    if (!sheetVerses.length) return
    const shouldSave = !sheetVerses.every((verse) => saved[verseKey(verse.surah_number, verse.verse_number)])
    void Promise.all(sheetVerses.map((verse) => {
      const key = verseKey(verse.surah_number, verse.verse_number)
      return !!saved[key] === shouldSave
        ? Promise.resolve()
        : toggleBookmark(verse.surah_number, verse.verse_number)
    }))
  }, [saved, sheetVerses])

  const openNoteDialog = useCallback(() => {
    if (!sheetVerses.length) return
    setSheetOpen(false)
    setNoteDialogKey((key) => key + 1)
    setNoteOpen(true)
  }, [sheetVerses.length])

  const handleSaveNote = useCallback(async (text: string) => {
    if (!sheetVerses.length) return
    await Promise.all(sheetVerses.map((verse) => saveNote(verse.surah_number, verse.verse_number, text)))
  }, [sheetVerses])

  const handlePlayAudio = useCallback((reciterId: string) => {
    const first = sheetVerses[0]
    if (!first) return
    void playSurah(reciterId, first.surah_number, { startAyah: first.verse_number })
    setSheetOpen(false)
    finishSelection(false)
  }, [finishSelection, sheetVerses])

  // ---------------------------------------------------------------- tab content renderers

  const renderSurahTab = () => (
    <FlatList
      data={surahs}
      keyExtractor={(item) => String(item.number)}
      renderItem={({ item }) => (
        <SurahCard
          surah={item}
          colors={colors}
          onPress={() => openReader(surahPageMap.get(item.number) ?? 1)}
        />
      )}
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    />
  )

  const renderJuzTab = () => (
    <FlatList
      data={juzList}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => {
        const page = juzPageMap.get(item.id) ?? 1
        const firstSurahNum = Number(Object.keys(item.verses)[0])
        const [startV] = Object.values(item.verses)[0]
        return (
          <NavCard
            title={`الجزء ${item.id}`}
            subtitle={`سورة ${surahName(firstSurahNum)} · الآية ${startV} · ص ${page}`}
            colors={colors}
            onPress={() => openReader(page)}
          />
        )
      }}
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    />
  )

  const renderHizbTab = () => (
    <FlatList
      data={hizbList}
      keyExtractor={(item) => `${item.hizb}-${item.quarter}`}
      renderItem={({ item }) => (
        <NavCard
          title={`الحزب ${item.hizb} · الربع ${item.quarter}`}
          subtitle={`سورة ${surahName(item.surah)} · الآية ${item.ayah}`}
          colors={colors}
          onPress={() => openReader(pageForVerse(item.surah, item.ayah, pageData))}
        />
      )}
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    />
  )

  const renderVerseCard = (verse: QuranVerseText, name: string) => {
    const key = verseKey(verse.surah_number, verse.verse_number)
    return (
      <VerseCard
        verse={verse}
        surahName={name}
        colors={colors}
        bookmarkColor={bookmarkColor}
        noteColor={noteColor}
        recitingColor={quranMarkColors.reciting[theme]}
        saved={!!saved[key]}
        noted={!!notes[key]}
        selected={selectedKeys.has(key)}
        reciting={recitingKey === key}
        onPressIn={() => onVersePressIn(verse)}
        onPressOut={onVersePressOut}
        onLongPress={() => onVerseLongPress(verse)}
      />
    )
  }

  const renderVerseList = (data: QuranVerseText[]) => (
    <FlatList
      data={data}
      keyExtractor={(verse) => verseKey(verse.surah_number, verse.verse_number)}
      ListEmptyComponent={
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Txt color={colors.mutedForeground} align="center">لا توجد بيانات</Txt>
        </View>
      }
      renderItem={({ item }) => renderVerseCard(item, surahName(item.surah_number))}
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    />
  )

  const renderSearchResults = () => (
    <SectionList<SearchItem, SearchSection>
      sections={searchSections}
      keyExtractor={(item) => {
        switch (item.type) {
          case 'surah': return `surah-${item.data.surah.number}`
          case 'juz': return `juz-${item.data.juz.id}`
          case 'hizb': return `hizb-${item.data.hizb.hizb}-${item.data.hizb.quarter}`
          case 'verse': {
            const { surah_number, verse_number } = item.data.verse
            return `verse-${verseKey(surah_number, verse_number)}`
          }
        }
      }}
      renderSectionHeader={({ section }) => (
        <View style={{
          marginHorizontal: -16,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 6,
          backgroundColor: colors.background,
        }}>
          <Txt size="xs" weight="semibold" color={colors.primary}>{section.title}</Txt>
        </View>
      )}
      renderItem={({ item }) => {
        switch (item.type) {
          case 'surah':
            return (
              <SurahCard
                surah={item.data.surah}
                colors={colors}
                onPress={() => openReader(item.data.page)}
              />
            )
          case 'juz':
            return (
              <NavCard
                title={`الجزء ${item.data.juz.id}`}
                subtitle={`سورة ${item.data.surahName} · الآية ${item.data.startVerse} · ص ${item.data.page}`}
                colors={colors}
                onPress={() => openReader(item.data.page)}
              />
            )
          case 'hizb':
            return (
              <NavCard
                title={`الحزب ${item.data.hizb.hizb} · الربع ${item.data.hizb.quarter}`}
                subtitle={`سورة ${item.data.surahName} · الآية ${item.data.hizb.ayah} · ص ${item.data.page}`}
                colors={colors}
                onPress={() => openReader(item.data.page)}
              />
            )
          case 'verse':
            return renderVerseCard(item.data.verse, item.data.surahName)
        }
      }}
      ListEmptyComponent={
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Txt color={colors.mutedForeground} align="center">لا توجد نتائج مطابقة</Txt>
        </View>
      }
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    />
  )

  const headerRight = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable
        onPress={() => setHeaderMenuOpen(true)}
        style={({ pressed }) => ({
          width: 32,
          height: 32,
          borderRadius: radius.lg,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.muted : 'transparent',
        })}
      >
        <Filter size={16} color={colors.foreground} />
      </Pressable>
    </View>
  )

  const firstVerse = sheetVerses[0]
  const bookmarkColor = quranMarkColors.bookmark[theme]
  const noteColor = quranMarkColors.note[theme]

  return (
    <AppShell title="القرآن الكريم" headerAccessory={headerRight} scrollable={false}>
      <View style={{ flex: 1, width: '100%' }}>
        {/* Quick actions */}
        <View style={{ padding: 16, paddingBottom: 0 }}>
          <Pressable
            onPress={continueReading}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 14,
              marginBottom: 12,
              borderRadius: radius.xl,
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <BookOpen size={20} color={colors.primaryForeground} />
              <View>
                <Txt size="sm" weight="semibold" color={colors.primaryForeground}>متابعة القراءة</Txt>
                <Txt size="xs" color={colorWithAlpha(colors.primaryForeground, 0.75)}>صفحة {lastPage}</Txt>
              </View>
            </View>
            <ChevronRight size={16} color={colorWithAlpha(colors.primaryForeground, 0.75)} />
          </Pressable>
        </View>

        {playerShown ? <QuranAudioPlayer onClose={dismissPlayer} /> : null}

        {selectionMode && sheetVerses.length ? (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginHorizontal: 16,
            marginBottom: 8,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.primary,
            backgroundColor: colors.card,
          }}>
            <Txt size="sm" weight="semibold" color={colors.primary}>{sheetVerses.length} آيات محددة</Txt>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable onPress={() => setSheetOpen(true)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.md, backgroundColor: colors.primary }}>
                <Txt size="xs" weight="semibold" color={colors.primaryForeground}>إجراءات</Txt>
              </Pressable>
              <Pressable onPress={() => finishSelection(false)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
                <Txt size="xs">إلغاء</Txt>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* One search for surahs, juz, hizb and verses */}
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: colors.input,
          borderRadius: radius.lg,
          paddingHorizontal: 12,
          marginHorizontal: 16,
          marginTop: 12,
          marginBottom: 4,
          backgroundColor: colors.card,
        }}>
          <Search size={16} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث في السور والأحزاب والأجزاء والآيات..."
            placeholderTextColor={colors.mutedForeground}
            style={{
              flex: 1,
              padding: 10,
              color: colors.foreground,
              fontFamily: font.regular,
              textAlign: 'right',
            }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <X size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        {showingSearch ? (
          <Txt size="xs" color={colors.mutedForeground} style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
            {resultCount} نتيجة للبحث
          </Txt>
        ) : null}

        {/* Saved / notes shortcuts – bookmark on the left, notes to its right */}
        <View style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: 8,
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 8,
        }}>
          <QuickAccessButton
            icon={<MessageSquarePlus size={13} color={noteColor} />}
            label="الملاحظات"
            count={notedVerses.length}
            color={noteColor}
            colors={colors}
            onPress={() => selectTab('notes')}
          />
          <QuickAccessButton
            icon={<Bookmark size={13} color={bookmarkColor} />}
            label="المحفوظات"
            count={savedVerses.length}
            color={bookmarkColor}
            colors={colors}
            onPress={() => selectTab('saved')}
          />
        </View>

        {/* Tabs */}
        <ScrollView
          horizontal
          style={{ flexGrow: 0, flexShrink: 0, height: 50 }}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: 'center', height: 50 }}
        >
          {TABS.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => selectTab(item.id)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: radius.full,
                backgroundColor: tab === item.id ? colors.primary : colors.secondary,
                borderWidth: tab === item.id ? 0 : 1,
                borderColor: colors.border,
              }}
            >
              <Txt
                size="xs"
                weight={tab === item.id ? 'semibold' : 'regular'}
                color={tab === item.id ? colors.primaryForeground : colors.foreground}
              >
                {item.label}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'saved' || tab === 'notes' ? (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingBottom: 4,
          }}>
            <Txt weight="semibold">{tab === 'saved' ? 'الآيات المحفوظة' : 'الآيات ذات الملاحظات'}</Txt>
            <Pressable onPress={() => selectTab('surah')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <ChevronRight size={15} color={colors.primary} style={{ transform: [{ rotate: '180deg' }] }} />
              <Txt size="xs" weight="semibold" color={colors.primary}>العودة إلى السور</Txt>
            </Pressable>
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
          {loading ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Txt color={colors.mutedForeground}>جارٍ تحميل القرآن...</Txt>
            </View>
          ) : showingSearch ? renderSearchResults()
            : tab === 'surah' ? renderSurahTab()
              : tab === 'hizb' ? renderHizbTab()
                : tab === 'juz' ? renderJuzTab()
                  : tab === 'saved' ? renderVerseList(savedVerses)
                    : tab === 'notes' ? renderVerseList(notedVerses)
                      : null}
        </View>
      </View>

      <VerseActionSheet
        visible={sheetOpen}
        verses={sheetVerses}
        surahName={surahName}
        saved={!!firstVerse && !!saved[verseKey(firstVerse.surah_number, firstVerse.verse_number)]}
        note={firstVerse ? notes[verseKey(firstVerse.surah_number, firstVerse.verse_number)] ?? '' : ''}
        selectionMode={selectionMode}
        onClose={() => finishSelection(false)}
        onToggleBookmark={handleToggleBookmark}
        onOpenNote={openNoteDialog}
        onPlayAudio={handlePlayAudio}
        onToggleSelectionMode={handleToggleSelectionMode}
      />

      <NoteDialog
        key={noteDialogKey}
        visible={noteOpen}
        surah={firstVerse?.surah_number ?? 0}
        verse={firstVerse?.verse_number ?? 0}
        surahName={firstVerse ? surahName(firstVerse.surah_number) : ''}
        initialNote={firstVerse ? notes[verseKey(firstVerse.surah_number, firstVerse.verse_number)] ?? '' : ''}
        verseCount={sheetVerses.length}
        onClose={() => { setNoteOpen(false); finishSelection(false) }}
        onSave={(text) => handleSaveNote(text)}
      />

      {/* Header menu: quick surah selection */}
      <Modal
        visible={headerMenuOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setHeaderMenuOpen(false)}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setHeaderMenuOpen(false)} />
          <View style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 12),
            gap: 10,
            maxHeight: '85%',
          }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 2 }} />
            <Txt weight="semibold" size="base">التنقل في القرآن</Txt>
            <Pressable onPress={() => { setHeaderMenuOpen(false); setSurahSheetOpen(true) }} style={{ padding: 13, borderRadius: 10, backgroundColor: colors.secondary }}>
              <Txt>اختيار سورة</Txt>
            </Pressable>
            <Pressable onPress={() => setHeaderMenuOpen(false)} style={{ alignItems: 'center', padding: 8 }}>
              <Txt color={colors.mutedForeground}>إغلاق</Txt>
            </Pressable>
          </View>
        </View>
      </Modal>

      <SurahSelectionSheet
        visible={surahSheetOpen}
        onClose={() => setSurahSheetOpen(false)}
        onSelect={(surah) => openReader(surahPageMap.get(surah.number) ?? 1)}
        activeSurahNumber={undefined}
      />
    </AppShell>
  )
}
