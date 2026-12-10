/**
 * Offline Tafsir reader for one ayah.
 *
 * Shows only the book that was opened, reads the exact `surah:aya` entry from
 * local files, and lets the reader move between ayahs without guessing keys.
 *
 * When `bookId` is provided (from the Tafsir selection sheet) that book is
 * opened directly; otherwise the last active book is restored from storage.
 */

import { ChevronLeft, ChevronRight, X } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native'

import { DEFAULT_TAFSIR_ID, TAFSIR_SOURCES } from './tafsir-model'
import { readTafsirEntry } from './tafsir'
import { getActiveTafsirId, setActiveTafsirId } from './storage'
import { fetchSurahs } from './data'
import { buildVerseCounts, nextVerseOf, previousVerseOf, type VerseCounts } from './verse-navigation'
import { radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

export type TafsirPanelProps = {
  visible: boolean
  surah: number
  verse: number
  onClose: () => void
  /** Optional book to open directly (passed from the Tafsir selection sheet). */
  bookId?: string
}

export function TafsirPanel({ visible, surah, verse, onClose, bookId: forcedBookId }: TafsirPanelProps) {
  const { colors } = useAppTheme()
  const [bookId, setBookId] = useState(forcedBookId ?? DEFAULT_TAFSIR_ID)
  const [entry, setEntry] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [current, setCurrent] = useState({ surah, verse })
  const [counts, setCounts] = useState<VerseCounts>(new Map())

  // Real verse counts per surah so "الآية التالية / السابقة" never point at an
  // ayah that does not exist and cross surah boundaries correctly.
  useEffect(() => {
    let alive = true
    void fetchSurahs().then((list) => {
      if (!alive) return
      setCounts(buildVerseCounts(list))
    })
    return () => { alive = false }
  }, [])

  const goToPreviousVerse = useCallback(() => {
    const target = previousVerseOf(current.surah, current.verse, counts)
    if (target) setCurrent(target)
  }, [current, counts])

  const goToNextVerse = useCallback(() => {
    const target = nextVerseOf(current.surah, current.verse, counts)
    if (target) setCurrent(target)
  }, [current, counts])

  const canGoPrevious = !!previousVerseOf(current.surah, current.verse, counts)
  const canGoNext = !!nextVerseOf(current.surah, current.verse, counts)

  const activeName = TAFSIR_SOURCES.find((source) => source.id === bookId)?.name ?? 'التفسير'

  // Open the requested book (or restore the last one) and reset to the tapped ayah.
  useEffect(() => {
    if (!visible) return
    let alive = true
    const initial = forcedBookId ?? DEFAULT_TAFSIR_ID
    void Promise.resolve().then(() => {
      if (!alive) return
      setBookId(initial)
      setCurrent({ surah, verse })
      void setActiveTafsirId(initial)
      if (!forcedBookId) {
        void getActiveTafsirId()
          .then((stored) => {
            if (alive && stored) setBookId(stored)
          })
          .catch(() => {})
      }
    })
    return () => { alive = false }
  }, [visible, forcedBookId, surah, verse])

  // Real loading state: the spinner is shown until the local entry is read.
  useEffect(() => {
    if (!visible) return
    let alive = true
    void Promise.resolve().then(async () => {
      if (!alive) return
      setLoading(true)
      setError(null)
      try {
        const text = await readTafsirEntry(bookId, current.surah, current.verse)
        if (!alive) return
        setEntry(text?.text ?? null)
        if (!text) setError('لا يوجد تفسير لهذه الآية في الكتاب المحدد')
      } catch {
        if (alive) setError('تعذّر قراءة التفسير المحلي')
      } finally {
        if (alive) setLoading(false)
      }
    })
    return () => { alive = false }
  }, [visible, bookId, current.surah, current.verse])

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            maxHeight: '86%',
            backgroundColor: colors.card,
            borderTopLeftRadius: radius['3xl'],
            borderTopRightRadius: radius['3xl'],
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 10,
            paddingHorizontal: 18,
            paddingBottom: 18,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
              paddingVertical: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <Txt weight="semibold">{activeName}</Txt>
              <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 2 }}>
                سورة {current.surah} · الآية {current.verse}
              </Txt>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          {loading ? (
            <View style={{ minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Txt size="xs" color={colors.mutedForeground}>جارٍ تحميل التفسير...</Txt>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 360, marginTop: 12 }}>
              <Txt
                family="amiri"
                size="lg"
                lh={38}
                color={error ? colors.destructive : colors.foreground}
                style={{ lineHeight: 38 }}
              >
                {entry ?? error ?? 'لا يوجد تفسير لهذه الآية'}
              </Txt>
            </ScrollView>
          )}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 14 }}>
            <Pressable
              onPress={goToPreviousVerse}
              disabled={!canGoPrevious}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: pressed || !canGoPrevious ? 0.5 : 1,
              })}
            >
              <ChevronRight size={16} color={colors.foreground} />
              <Txt size="sm">السابق</Txt>
            </Pressable>
            <Pressable
              onPress={goToNextVerse}
              disabled={!canGoNext}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: radius.lg,
                backgroundColor: canGoNext ? colors.primary : colors.border,
                borderWidth: 1,
                borderColor: canGoNext ? colors.primary : colors.border,
                opacity: pressed || !canGoNext ? 0.6 : 1,
              })}
            >
              <Txt size="sm" weight="semibold" color={colors.primaryForeground}>التالي</Txt>
              <ChevronLeft size={16} color={colors.primaryForeground} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}
