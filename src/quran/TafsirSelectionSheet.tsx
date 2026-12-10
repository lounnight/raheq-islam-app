/**
 * Single-column sheet for downloading and reading Tafsir books, integrated into
 * the verse action flow.
 *
 * - A book that is not downloaded: tapping the row (or the download icon)
 *   starts the real download of the book via the existing download manager.
 * - A downloaded book: tapping the row (or the storage/database icon) opens the
 *   Tafsir content reader for the active verse, preserving the exact
 *   surah:verse mapping from the selected verse.
 * - Real transfer progress is shown inline in this sheet.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'

import { Database, Download, X } from 'lucide-react-native'
import { downloadTafsir, getTafsirState, useTafsirDownloads } from './tafsir'
import { TAFSIR_SOURCES } from './tafsir-model'
import { setActiveTafsirId } from './storage'
import { colorWithAlpha, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'
import { TafsirPanel } from './TafsirPanel'

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ب'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ك`
  return `${(bytes / (1024 * 1024)).toFixed(1)} م`
}

function formatProgress(source: (typeof TAFSIR_SOURCES)[0]): string {
  const state = getTafsirState(source.id)
  if (!state) return 'غير محمّل'
  switch (state.status) {
    case 'ready':
      return `مكتمل · ${formatBytes(state.bytesTotal > 0 ? state.bytesTotal : state.sizeOnDisk)}`
    case 'downloading':
      if (state.bytesTotal <= 0) return 'جارٍ التحميل'
      return `جارٍ التحميل ${Math.round((state.bytesWritten / state.bytesTotal) * 100)}%`
    case 'paused':
      return 'متوقّف مؤقتًا'
    case 'error':
      return state.error ?? 'فشل'
    default:
      return 'غير محمّل'
  }
}

export function TafsirSelectionSheet({
  visible,
  surah,
  verse,
  onClose,
}: {
  visible: boolean
  surah: number
  verse: number
  onClose: () => void
}) {
  const { colors } = useAppTheme()
  const { height } = useWindowDimensions()
  const downloads = useTafsirDownloads()
  const [activeBook, setActiveBook] = useState<string | null>(null)
  const [openPanel, setOpenPanel] = useState(false)

  const readyBooks = useMemo(
    () => TAFSIR_SOURCES.filter((source) => downloads[source.id]?.status === 'ready'),
    [downloads],
  )

  const handleSelect = useCallback(
    async (source: (typeof TAFSIR_SOURCES)[0]) => {
      const state = downloads[source.id]
      if (state?.status === 'ready') {
        setActiveBook(source.id)
        await setActiveTafsirId(source.id)
        setOpenPanel(true)
      } else {
        try {
          await downloadTafsir(source.id)
        } catch (error) {
          Alert.alert(
            'تعذّر تحميل التفسير',
            error instanceof Error ? error.message : 'تحقق من الاتصال ثم أعد المحاولة',
          )
        }
      }
    },
    [downloads],
  )

  const isMounted = useRef(true)
  useEffect(() => {
    isMounted.current = true
    if (!visible && isMounted.current) {
      setActiveBook(null)
      setOpenPanel(false)
    }
    return () => {
      isMounted.current = false
    }
  }, [visible])

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            maxHeight: Math.min(height * 0.86, 760),
            backgroundColor: colors.card,
            borderTopLeftRadius: radius['3xl'],
            borderTopRightRadius: radius['3xl'],
            borderTopWidth: 1,
            borderTopColor: colors.border,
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
            <View>
              <Txt weight="semibold">اختيار التفسير</Txt>
              <Txt size="xs" color={colors.mutedForeground}>
                اضغط على كتاب لتحميله أو قراءته
              </Txt>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView style={{ paddingHorizontal: 16 }} showsVerticalScrollIndicator={false}>
            {readyBooks.length === 0 && (
              <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                <Txt size="sm" color={colors.mutedForeground} align="center">
                  لم تنزّل أي تفسير بعد. اختر كتابًا لبدء التحميل.
                </Txt>
              </View>
            )}
            {TAFSIR_SOURCES.map((source) => {
              const state = downloads[source.id]
              const ready = state?.status === 'ready'
              const active = ready && activeBook === source.id
              return (
                <Pressable
                  key={source.id}
                  onPress={() => void handleSelect(source)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 12,
                    paddingHorizontal: 12,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colorWithAlpha(colors.primary, 0.06) : colors.card,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <Txt
                      weight={active ? 'semibold' : 'medium'}
                      size="sm"
                      color={active ? colors.primary : colors.foreground}
                    >
                      {source.name}
                    </Txt>
                    <Txt size="xs" color={colors.mutedForeground}>
                      {state ? formatProgress(source) : 'غير محمّل'}
                    </Txt>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {ready ? (
                      <Database size={18} color={colors.primary} />
                    ) : (
                      <Download
                        size={18}
                        color={colors.primary}
                        onPress={() => void handleSelect(source)}
                      />
                    )}
                  </View>
                </Pressable>
              )
            })}
          </ScrollView>

          {openPanel && (
            <TafsirPanel
              visible={visible}
              bookId={activeBook ?? undefined}
              surah={surah}
              verse={verse}
              onClose={() => setOpenPanel(false)}
            />
          )}
        </View>
      </View>
    </Modal>
  )
}
