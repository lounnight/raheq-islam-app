/**
 * Dedicated full-screen Mushaf reader screen.
 *
 * Route: /quran-reader?page=<n>
 *
 * Features:
 * - Full-screen immersive mode (hides status/nav bars)
 * - Wakelock via expo-keep-awake
 * - Horizontal swipe page navigation
 * - On-demand QCF2 font loading
 * - Prefetch adjacent pages
 * - Verse actions, offline Tafsir, recitation highlighting, auto page turns
 */

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import * as NavigationBar from 'expo-navigation-bar'
import { useLocalSearchParams } from 'expo-router'
import { setStatusBarHidden, StatusBar } from 'expo-status-bar'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  AppState,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  type AppStateStatus,
  type ListRenderItemInfo,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MushafPage } from '../src/quran/MushafPage'
import { SurahSelectionSheet } from '../src/quran/SurahSelectionSheet'
import { VerseActionSheet } from '../src/quran/VerseActionSheet'
import { NoteDialog } from '../src/quran/NoteDialog'
import { QuranAudioPlayer } from '../src/quran/QuranAudioPlayer'
import {
  fetchJuz,
  fetchPageData,
  fetchPageLayout,
  fetchSurahs,
  getCachedPageLayout,
  getVerseText,
  getVersesInRange,
  isValidPage,
  toArabicIndic,
  TOTAL_PAGES,
} from '../src/quran/data'
import { prefetchAdjacentFonts } from '../src/quran/fonts'
import {
  dismissPlayer,
  playSurah,
  setFollowReciter,
  useFollowReciter,
  usePlayerVisible,
  useQuranAudio,
} from '../src/quran/audio'
import { resolveFollowPage } from '../src/quran/playback-sync'
import { usePlayerAutoHide } from '../src/quran/usePlayerAutoHide'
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
  JuzMeta,
  NormalizedPageLayout,
  SelectedVerse,
  SavedMap,
  NotesMap,
  QuranVerseText,
  SurahMeta,
} from '../src/quran/types'
import { useAppTheme } from '../src/theme'
import { Txt } from '../src/ui'

const AWAKE_TAG = 'quran-reader'
const PAGES = Array.from({ length: TOTAL_PAGES }, (_, i) => i + 1)
/** Bottom strip occupied by the player card; taps here belong to its buttons. */
const PLAYER_AREA_HEIGHT = 150

type VerseLocation = { surah: number; verse: number }

function isBefore(a: VerseLocation, b: VerseLocation): boolean {
  return a.surah < b.surah || (a.surah === b.surah && a.verse <= b.verse)
}

function normalizeRange(a: VerseLocation, b: VerseLocation): SelectedVerse {
  return isBefore(a, b)
    ? { startSurah: a.surah, startVerse: a.verse, endSurah: b.surah, endVerse: b.verse }
    : { startSurah: b.surah, startVerse: b.verse, endSurah: a.surah, endVerse: a.verse }
}

// ------------------------------------------------------------------ layout cache hook

function usePageLayout(page: number): { layout: NormalizedPageLayout | null; loading: boolean } {
  const [layout, setLayout] = useState<NormalizedPageLayout | null>(() => getCachedPageLayout(page))
  const [loading, setLoading] = useState(() => !getCachedPageLayout(page))

  useEffect(() => {
    if (!isValidPage(page)) return
    let alive = true
    void Promise.resolve().then(async () => {
      const cached = getCachedPageLayout(page)
      if (cached) {
        if (!alive) return
        setLayout(cached)
        setLoading(false)
        return
      }
      setLoading(true)
      const data = await fetchPageLayout(page)
      if (!alive) return
      setLayout(data)
      setLoading(false)
    })
    return () => { alive = false }
  }, [page])

  return { layout, loading }
}

// ------------------------------------------------------------------ page item component

type PageItemProps = {
  page: number
  width: number
  availableHeight: number
  selection: SelectedVerse | null
  reciting: VerseLocation | null
  saved: SavedMap
  notes: NotesMap
  onVersePressIn: (surah: number, verse: number) => void
  onVersePressOut: (surah: number, verse: number) => void
  onVerseLongPress: (surah: number, verse: number) => void
  onPageNumberPress: () => void
}

const PageItem = memo(function PageItem({
  page,
  width,
  availableHeight,
  selection,
  reciting,
  saved,
  notes,
  onVersePressIn,
  onVersePressOut,
  onVerseLongPress,
  onPageNumberPress,
}: PageItemProps) {
  const { layout, loading } = usePageLayout(page)

  return (
    <View style={{ width, flex: 1, justifyContent: 'center' }}>
      <MushafPage
        page={page}
        layout={layout}
        loadingLayout={loading}
        availableWidth={width}
        availableHeight={availableHeight}
        selection={selection}
        reciting={reciting}
        saved={saved}
        notes={notes}
        onVersePressIn={onVersePressIn}
        onVersePressOut={onVersePressOut}
        onVerseLongPress={onVerseLongPress}
        onPageNumberPress={onPageNumberPress}
      />
    </View>
  )
})

// ------------------------------------------------------------------ immersive mode

function enterImmersive() {
  setStatusBarHidden(true, 'fade')
  void NavigationBar.setVisibilityAsync('hidden')
}

function exitImmersive() {
  setStatusBarHidden(false, 'fade')
  void NavigationBar.setVisibilityAsync('visible')
}

// ------------------------------------------------------------------ reader screen

export default function QuranReaderScreen() {
  const { page: pageParam } = useLocalSearchParams<{ page: string }>()
  const { colors } = useAppTheme()
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const headerTop = Math.max(insets.top, 4)
  const headerRowHeight = 28
  const headerHeight = headerTop + headerRowHeight

  const initialPage = Math.max(1, Math.min(TOTAL_PAGES, Number(pageParam) || 1))
  const [currentPage, setCurrentPage] = useState(initialPage)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [jumpValue, setJumpValue] = useState('')
  const [jumpError, setJumpError] = useState<string | null>(null)
  const [surahSheetOpen, setSurahSheetOpen] = useState(false)
  const [verseLoadError, setVerseLoadError] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetVerses, setSheetVerses] = useState<QuranVerseText[]>([])
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDialogKey, setNoteDialogKey] = useState(0)
  const [selectionRange, setSelectionRange] = useState<SelectedVerse | null>(null)
  const [selectionAnchor, setSelectionAnchor] = useState<VerseLocation | null>(null)
  const [selectionMode, setSelectionMode] = useState(false)

  const saved = useSavedMap()
  const notes = useNotesMap()
  const audio = useQuranAudio()
  const playerShown = usePlayerVisible()
  const followReciter = useFollowReciter()

  // Keep taps on the reader's own controls from toggling the audio panel.
  const ignorePlayerTap = useCallback((_x: number, y: number, panelVisible: boolean) => {
    if (jumpOpen || surahSheetOpen || sheetOpen || noteOpen || selectionMode) return true
    if (y <= headerHeight) return true
    if (panelVisible && y >= screenHeight - PLAYER_AREA_HEIGHT) return true
    return false
  }, [headerHeight, jumpOpen, noteOpen, screenHeight, selectionMode, sheetOpen, surahSheetOpen])
  const player = usePlayerAutoHide(playerShown, ignorePlayerTap)

  const [surahs, setSurahs] = useState<SurahMeta[]>([])
  const [juzList, setJuzList] = useState<JuzMeta[]>([])
  const [pageData, setPageData] = useState<{ surah: number; start: number; end: number }[]>([])
  const flatListRef = useRef<FlatList>(null)
  const programmaticPage = useRef<number | null>(null)
  const userDragging = useRef(false)
  const currentPageRef = useRef(initialPage)
  const longPressHandled = useRef(false)
  const verseRequestId = useRef(0)

  const navigateTo = useCallback((page: number) => {
    if (!isValidPage(page)) return false
    programmaticPage.current = page
    currentPageRef.current = page
    flatListRef.current?.scrollToIndex({ index: page - 1, animated: true })
    setCurrentPage(page)
    void setLastPage(page)
    return true
  }, [])

  const openVerses = useCallback((
    range: SelectedVerse,
    loader: Promise<QuranVerseText[]>,
    openSheet = true,
  ) => {
    // The highlight starts as soon as the ayah is touched, even before text loads.
    setSelectionRange(range)
    setVerseLoadError(null)
    const requestId = ++verseRequestId.current
    void loader.then((verses) => {
      if (requestId !== verseRequestId.current) return
      setSheetVerses(verses)
      if (openSheet && verses.length) setSheetOpen(true)
    }).catch(() => {
      if (requestId !== verseRequestId.current) return
      setSheetVerses([])
      setVerseLoadError('تعذّر تحميل نص الآية. تحقق من الاتصال ثم أعد المحاولة.')
    })
  }, [])

  const handleVerse = useCallback((surah: number, verse: number, openSheet: boolean) => {
    const location = { surah, verse }
    if (selectionMode && selectionAnchor) {
      const range = normalizeRange(selectionAnchor, location)
      openVerses(range, getVersesInRange(range), openSheet)
      return
    }
    openVerses(
      { startSurah: surah, startVerse: verse, endSurah: surah, endVerse: verse },
      getVerseText(surah, verse).then((text) => text ? [text] : []),
      openSheet,
    )
  }, [openVerses, selectionAnchor, selectionMode])

  const onVersePressIn = useCallback((surah: number, verse: number) => {
    if (sheetOpen) return
    longPressHandled.current = false
    handleVerse(surah, verse, false)
  }, [handleVerse, sheetOpen])

  const onVersePressOut = useCallback(() => {
    // A short press highlights only while the finger is down. A long press keeps
    // the highlight because the actions modal now owns it until it is closed.
    if (longPressHandled.current || sheetOpen || selectionMode) return
    setSelectionRange(null)
    setSheetVerses([])
    setVerseLoadError(null)
  }, [selectionMode, sheetOpen])

  const onVerseLongPress = useCallback((surah: number, verse: number) => {
    longPressHandled.current = true
    handleVerse(surah, verse, true)
  }, [handleVerse])

  const finishSelection = useCallback((openActions = false) => {
    longPressHandled.current = false
    setSelectionMode(false)
    setSelectionAnchor(null)
    setSelectionRange(null)
    setSheetVerses([])
    setVerseLoadError(null)
    setSheetOpen(openActions)
  }, [])

  const handleToggleSelectionMode = useCallback(() => {
    if (selectionMode) {
      // "إنهاء التحديد" must remove the range highlight as well as the mode.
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
      return !!saved[key] === shouldSave ? Promise.resolve() : toggleBookmark(verse.surah_number, verse.verse_number)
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

  const surahName = useCallback((surahNumber: number): string => {
    return surahs.find((item) => item.number === surahNumber)?.name ?? String(surahNumber)
  }, [surahs])

  // Immersive mode and wakelock on mount/unmount
  useEffect(() => {
    return () => {
      verseRequestId.current = Number.MAX_SAFE_INTEGER
      exitImmersive()
      void deactivateKeepAwake(AWAKE_TAG)
    }
  }, [])

  useEffect(() => {
    prefetchAdjacentFonts(currentPage)
  }, [currentPage])

  useEffect(() => {
    if (AppState.currentState === 'active') {
      enterImmersive()
      void activateKeepAwakeAsync(AWAKE_TAG)
    }
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        enterImmersive()
        void activateKeepAwakeAsync(AWAKE_TAG)
      } else {
        exitImmersive()
        void deactivateKeepAwake(AWAKE_TAG)
      }
    })
    return () => sub.remove()
  }, [])

  useEffect(() => {
    let alive = true
    void Promise.all([
      fetchSurahs(), fetchJuz(), fetchPageData(), getLastPage(),
    ]).then(([allSurahs, allJuz, allPages, lastPage]) => {
      if (!alive) return
      setSurahs(allSurahs)
      setJuzList(allJuz)
      setPageData(allPages)
      if (!pageParam && lastPage !== initialPage) {
        currentPageRef.current = lastPage
        setCurrentPage(lastPage)
        setTimeout(() => flatListRef.current?.scrollToIndex({ index: lastPage - 1, animated: false }), 60)
      }
    }).catch(() => {})
    return () => { alive = false }
  }, [initialPage, pageParam])

  // Page following is enabled by any transport action and suspended by a manual
  // swipe. The target itself comes only from real timing data in the audio
  // engine, so the reader can never turn to a guessed page.
  const followPage = useMemo(() => resolveFollowPage({
    pageData,
    playing: audio.playing,
    surah: audio.surah,
    activeAyah: audio.activeAyah,
    currentPage,
    followEnabled: followReciter,
    allowPaused: audio.targetAyah !== null,
  }), [
    audio.activeAyah, audio.playing, audio.surah, audio.targetAyah,
    currentPage, followReciter, pageData,
  ])

  useEffect(() => {
    if (followPage === null) return
    let alive = true
    void Promise.resolve().then(() => {
      if (alive) navigateTo(followPage)
    })
    return () => { alive = false }
  }, [followPage, navigateTo])

  // Scroll to initial page on mount
  useEffect(() => {
    if (initialPage > 1) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToIndex({ index: initialPage - 1, animated: false })
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [initialPage])

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
      if (viewableItems.length === 0) return
      const page = viewableItems[0].item as number
      const target = programmaticPage.current
      if (target !== null && page !== target && !userDragging.current) return
      if (target !== null && page === target) programmaticPage.current = null
      if (userDragging.current && page !== currentPageRef.current) {
        setFollowReciter(false)
      }
      if (page === currentPageRef.current) return
      currentPageRef.current = page
      setCurrentPage(page)
      void setLastPage(page)
    },
    []
  )

  const onScrollBeginDrag = useCallback(() => {
    userDragging.current = true
  }, [])

  const onMomentumScrollEnd = useCallback(() => {
    userDragging.current = false
    programmaticPage.current = null
  }, [])

  const viewabilityConfig = useMemo(() => ({ itemVisiblePercentThreshold: 50 }), [])

  const pageMeta = pageData[currentPage - 1]
  const currentSurah = surahs.find((surah) => surah.number === pageMeta?.surah)?.name ?? ''
  const currentJuz = useMemo(() => {
    if (!pageMeta) return 1
    return juzList.find((juz) => {
      const range = juz.verses[String(pageMeta.surah)]
      return range && pageMeta.start >= range[0] && pageMeta.start <= range[1]
    })?.id ?? 1
  }, [juzList, pageMeta])

  const availablePageHeight = Math.max(1, screenHeight - headerHeight)

  const reciting = useMemo(
    () => audio.surah && audio.activeAyah
      ? { surah: audio.surah, verse: audio.activeAyah }
      : null,
    [audio.activeAyah, audio.surah],
  )

  const openJump = useCallback(() => {
    setJumpValue(String(currentPage))
    setJumpError(null)
    setJumpOpen(true)
  }, [currentPage])

  const submitJump = useCallback(() => {
    const page = Number(jumpValue)
    if (!Number.isInteger(page) || !isValidPage(page)) {
      setJumpError('أدخل رقم صفحة صحيحاً بين 1 و604')
      return
    }
    setJumpError(null)
    navigateTo(page)
    setJumpOpen(false)
  }, [jumpValue, navigateTo])

  const renderItem = useCallback(
    ({ item: page }: ListRenderItemInfo<number>) => (
      <PageItem
        page={page}
        width={screenWidth}
        availableHeight={availablePageHeight}
        selection={selectionRange}
        reciting={reciting}
        saved={saved}
        notes={notes}
        onVersePressIn={onVersePressIn}
        onVersePressOut={onVersePressOut}
        onVerseLongPress={onVerseLongPress}
        onPageNumberPress={openJump}
      />
    ),
    [
      availablePageHeight, notes, onVerseLongPress, onVersePressIn, onVersePressOut,
      openJump, reciting, saved, screenWidth, selectionRange,
    ]
  )

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({ length: screenWidth, offset: screenWidth * index, index }),
    [screenWidth]
  )

  const firstVerse = sheetVerses[0]
  const selectionCount = sheetVerses.length

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.background }}
      onTouchStartCapture={player.onTouchStartCapture}
      onTouchEndCapture={player.onTouchEndCapture}
    >
      <StatusBar hidden animated />

      {/* Mushaf header: Juz (right) + Surah (left), vertically centered together. */}
      <View style={{
        height: headerHeight,
        paddingTop: headerTop,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        justifyContent: 'center',
      }}>
        <View style={{ height: headerRowHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 }}>
          <Pressable onPress={() => setSurahSheetOpen(true)} hitSlop={10}>
            <Txt
              allowFontScaling={false}
              numberOfLines={1}
              style={{
                flex: 1,
                textAlign: 'left',
                fontFamily: 'Cairo_600SemiBold',
                fontSize: 12,
                lineHeight: 16,
                includeFontPadding: false,
                textAlignVertical: 'center',
                maxWidth: screenWidth * 0.42,
              }}
            >
              {currentSurah ? `سورة ${currentSurah}` : ''}
            </Txt>
          </Pressable>
          <Txt
            allowFontScaling={false}
            style={{
              fontFamily: 'Cairo_600SemiBold',
              fontSize: 12,
              lineHeight: 16,
              includeFontPadding: false,
              textAlignVertical: 'center',
              textAlign: 'right',
            }}
          >
            الجزء {toArabicIndic(currentJuz)}
          </Txt>
        </View>
      </View>

      {verseLoadError ? (
        <View style={{
          position: 'absolute',
          top: headerHeight + 8,
          left: 12,
          right: 12,
          zIndex: 5,
          padding: 10,
          borderRadius: 10,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.destructive,
        }}
        >
          <Txt size="xs" color={colors.destructive} align="center">{verseLoadError}</Txt>
        </View>
      ) : null}

      {/* Page order is ascending: a leftward gesture advances through the Mushaf. */}
      <FlatList
        ref={flatListRef}
        data={PAGES}
        keyExtractor={(p) => String(p)}
        renderItem={renderItem}
        horizontal
        pagingEnabled
        scrollEnabled={!sheetOpen}
        showsHorizontalScrollIndicator={false}
        inverted={false}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={getItemLayout}
        initialScrollIndex={initialPage - 1}
        windowSize={3}
        maxToRenderPerBatch={3}
        initialNumToRender={1}
        removeClippedSubviews
        decelerationRate="fast"
        snapToInterval={screenWidth}
        snapToAlignment="start"
        disableIntervalMomentum
      />

      <Modal visible={jumpOpen} transparent animationType="fade" onRequestClose={() => setJumpOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0008' }}>
          <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 20, gap: 12 }}>
            <Txt weight="semibold">الانتقال إلى صفحة أو سورة</Txt>
            <TextInput
              value={jumpValue}
              onChangeText={setJumpValue}
              keyboardType="number-pad"
              placeholder="رقم الصفحة"
              style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, color: colors.foreground, textAlign: 'right' }}
            />
            <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {surahs.map((surah) => (
                <Pressable
                  key={surah.number}
                  onPress={() => {
                    const page = pageData.findIndex((p) => p.surah === surah.number) + 1
                    if (!isValidPage(page)) {
                      setJumpError('بيانات الصفحات غير جاهزة بعد، حاول مرة أخرى')
                      return
                    }
                    navigateTo(page)
                    setJumpOpen(false)
                  }}
                  style={{ padding: 7, borderRadius: 8, backgroundColor: colors.secondary }}
                >
                  <Txt size="xs">{surah.name}</Txt>
                </Pressable>
              ))}
            </ScrollView>
            {jumpError ? (
              <Txt size="xs" color={colors.destructive} align="center">{jumpError}</Txt>
            ) : null}
            <Pressable onPress={submitJump} style={{ padding: 12, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center' }}>
              <Txt color={colors.primaryForeground}>انتقال للصفحة</Txt>
            </Pressable>
            <Pressable onPress={() => setJumpOpen(false)} style={{ alignItems: 'center', padding: 8 }}>
              <Txt color={colors.mutedForeground}>إغلاق</Txt>
            </Pressable>
          </View>
        </View>
      </Modal>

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
        verseCount={selectionCount}
        onClose={() => { setNoteOpen(false); finishSelection(false) }}
        onSave={(text) => handleSaveNote(text)}
      />

      {selectionMode && selectionRange ? (
        <View style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: player.visible ? 92 : 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 18,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.primary,
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 10,
          elevation: 6,
        }}
        >
          <Txt size="sm" weight="semibold" color={colors.primary}>{selectionCount} آيات محددة</Txt>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable onPress={() => setSheetOpen(true)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.primary }}>
              <Txt size="xs" weight="semibold" color={colors.primaryForeground}>إجراءات</Txt>
            </Pressable>
            <Pressable onPress={() => finishSelection(false)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}>
              <Txt size="xs">إلغاء</Txt>
            </Pressable>
          </View>
        </View>
      ) : null}

      {audio.surah ? (
        <Animated.View
          pointerEvents={player.visible ? 'auto' : 'none'}
          style={[
            { position: 'absolute', left: 0, right: 0, bottom: 0 },
            player.animatedStyle,
          ]}
        >
          <QuranAudioPlayer onClose={dismissPlayer} />
        </Animated.View>
      ) : null}

      <SurahSelectionSheet
        visible={surahSheetOpen}
        onClose={() => setSurahSheetOpen(false)}
        onSelect={(surah) => openSurah(surah.number)}
        activeSurahNumber={pageData[currentPage - 1]?.surah ?? null}
      />
    </View>
  )

  function openSurah(surahNumber: number) {
    const page = pageData.findIndex((p) => p.surah === surahNumber) + 1
    if (!isValidPage(page)) return
    navigateTo(page)
    setSurahSheetOpen(false)
  }
}
