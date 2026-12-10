/**
 * Reciter picker shown when the user taps "تشغيل التلاوة".
 *
 * - Tapping a reciter selects it. If the selected surah is not downloaded yet,
 *   the download starts with an inline message; once it is ready, tapping the
 *   reciter plays it from the offline file.
 * - Progress is shown inline in this sheet.
 */

import { Check, Download, Pause, Play, RotateCcw, Trash2, X } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native'

import {
  cancelAudioDownload,
  deleteAudioDownload,
  downloadAudioSurah,
  fetchReciters,
  getCachedReciters,
  pauseAudioDownload,
  resumeAudioDownload,
  retryAudioDownload,
  selectReciter,
  useAudioDownloads,
  useSelectedReciterId,
  type AudioDownloadStatus,
  type AudioReciter,
} from './audio'
import { fetchSurahs } from './data'
import { colorWithAlpha, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

/** Strip tashkeel/tatweel so the CDN name reads "الفاتحة" instead of "ٱلْفَاتِحَةِ". */
function plainSurahName(name: string): string {
  return name
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\u0671/g, 'ا')
    .trim()
}

export function ReciterSelectionSheet({
  visible,
  surah,
  onClose,
  onChoose,
  playOnChoose = false,
  selectOnChoose = true,
}: {
  visible: boolean
  /** Surah of the selected verse; downloads are limited to this surah. */
  surah: number
  onClose: () => void
  /** Called with the chosen reciter id so the caller can start playback. */
  onChoose: (reciterId: string) => void
  /** Player mode: every tap plays, downloading is started but never blocks playback. */
  playOnChoose?: boolean
  /** Default mode selects the reciter here; player mode lets the engine do it. */
  selectOnChoose?: boolean
}) {
  const { colors } = useAppTheme()
  const { height } = useWindowDimensions()
  const selectedId = useSelectedReciterId()
  const downloads = useAudioDownloads()
  const [reciters, setReciters] = useState<AudioReciter[]>(() => getCachedReciters())
  const [surahLabel, setSurahLabel] = useState(`سورة ${surah}`)
  const [loading, setLoading] = useState(true)
  const [progressReciter, setProgressReciter] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastStatus = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!visible) return
    let alive = true
    // Keep the cached/fallback reciter list when offline; only the optional
    // surah name needs the network.
    void Promise.allSettled([fetchReciters(), fetchSurahs()])
      .then(([reciterResult, surahResult]) => {
        if (!alive) return
        setReciters(reciterResult.status === 'fulfilled' ? reciterResult.value : getCachedReciters())
        if (surahResult.status === 'fulfilled') {
          const name = surahResult.value.find((item) => item.number === surah)?.name
          if (name) setSurahLabel(`سورة ${plainSurahName(name)}`)
        }
        setLoading(false)
      })
    return () => { alive = false }
  }, [visible, surah])

  useEffect(() => () => {
    if (messageTimer.current) clearTimeout(messageTimer.current)
  }, [])

  const showMessage = useCallback((text: string) => {
    setMessage(text)
    if (messageTimer.current) clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setMessage(null), 2600)
  }, [])

  const downloadStatus = (reciterId: string): AudioDownloadStatus | undefined =>
    downloads[`${reciterId}:${surah}`]

  const handleSelect = useCallback(
    (reciter: AudioReciter) => {
      const status = downloads[`${reciter.id}:${surah}`]?.status
      const busy = status === 'downloading' || status === 'queued' || status === 'paused'
      setProgressReciter(reciter.id)

      if (playOnChoose) {
        // The player keeps the current ayah: the caller switches the reciter
        // in the engine. Offline audio is requested, but playback continues
        // from the provider's stream while the file is not ready.
        if (!busy && status !== 'ready') {
          showMessage(`جارٍ تحميل ${surahLabel} · التشغيل عبر الإنترنت`)
          void downloadAudioSurah(reciter.id, surah)
        } else if (busy) {
          showMessage(`${surahLabel} قيد التحميل · التشغيل عبر الإنترنت`)
        } else {
          setMessage(null)
        }
        onChoose(reciter.id)
        return
      }

      if (selectOnChoose) void selectReciter(reciter.id)
      if (status === 'ready') {
        setMessage(null)
        onChoose(reciter.id)
      } else if (busy) {
        showMessage(`${surahLabel} قيد التحميل`)
      } else {
        showMessage(`جارٍ تحميل ${surahLabel}`)
        void downloadAudioSurah(reciter.id, surah)
      }
    },
    [downloads, onChoose, playOnChoose, selectOnChoose, showMessage, surah, surahLabel],
  )

  /** Every download control is wired to the durable audio task, not a stub. */
  const handleDownloadAction = useCallback((
    reciter: AudioReciter,
    status: AudioDownloadStatus | undefined,
    action: 'download' | 'pause' | 'resume' | 'cancel' | 'retry' | 'delete',
  ) => {
    setProgressReciter(reciter.id)
    switch (action) {
      case 'download':
        showMessage(`جارٍ تحميل ${surahLabel}`)
        void downloadAudioSurah(reciter.id, surah)
        break
      case 'pause':
        pauseAudioDownload(reciter.id, surah)
        showMessage('تم إيقاف التحميل مؤقتًا')
        break
      case 'resume':
        resumeAudioDownload(reciter.id, surah)
        showMessage('تم استئناف التحميل')
        break
      case 'cancel':
        cancelAudioDownload(reciter.id, surah)
        showMessage('تم إلغاء التحميل')
        break
      case 'retry':
        retryAudioDownload(reciter.id, surah)
        showMessage('تمت إعادة محاولة التحميل')
        break
      case 'delete':
        void deleteAudioDownload(reciter.id, surah).then(() => {
          showMessage('تم حذف الملف المحمل')
        }).catch(() => {
          showMessage('تعذّر حذف الملف المحمل')
        })
        break
    }
  }, [showMessage, surah, surahLabel])

  useEffect(() => {
    if (!progressReciter) return
    const status = downloads[`${progressReciter}:${surah}`]?.status
    const previous = lastStatus.current
    lastStatus.current = status
    if (status === 'ready' && previous && previous !== 'ready') {
      showMessage(`تم تحميل ${surahLabel}`)
    } else if (status === 'error' && previous !== 'error') {
      showMessage(downloads[`${progressReciter}:${surah}`]?.error ?? 'تعذّر تحميل السورة، اضغط مرة أخرى للمحاولة')
    }
  }, [downloads, progressReciter, showMessage, surah, surahLabel])

  const activeState = progressReciter ? downloadStatus(progressReciter) : undefined
  const currentFraction =
    activeState?.bytesTotal && activeState.bytesTotal > 0
      ? Math.min(1, activeState.bytesWritten / activeState.bytesTotal)
      : 0
  const showProgress = activeState?.status === 'downloading' || activeState?.status === 'queued'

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
              <Txt weight="semibold">اختر القارئ</Txt>
              <Txt size="xs" color={colors.mutedForeground}>
                {playOnChoose
                  ? 'اضغط على قارئ للاستماع إليه؛ يُنزّل الصوت عند الحاجة'
                  : 'اضغط على قارئ لتحميل السورة المحددة، ثم اضغط مرة أخرى للتشغيل'}
              </Txt>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          {message ? (
            <View style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
              <Txt size="xs" weight="semibold" color={colors.primary}>{message}</Txt>
            </View>
          ) : null}

          {showProgress ? (
            <View style={{ paddingHorizontal: 18, paddingBottom: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Txt size="xs" color={colors.mutedForeground}>
                  {activeState?.status === 'queued'
                    ? `${surahLabel} · في الانتظار`
                    : `${surahLabel} · جارٍ التحميل`}
                </Txt>
                <Txt size="xs" weight="semibold" color={colors.primary}>
                  {Math.round(currentFraction * 100)}%
                </Txt>
              </View>
              <View
                style={{
                  height: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.secondary,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${currentFraction * 100}%`,
                    height: '100%',
                    borderRadius: radius.full,
                    backgroundColor: colors.primary,
                  }}
                />
              </View>
            </View>
          ) : null}

          <ScrollView style={{ paddingHorizontal: 16 }} showsVerticalScrollIndicator={false}>
            {loading ? (
              <View style={{ paddingVertical: 24, alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Txt size="sm" color={colors.mutedForeground}>
                  جارٍ تحميل قائمة القارئين...
                </Txt>
              </View>
            ) : reciters.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                <Txt size="sm" color={colors.mutedForeground}>
                  تعذّر تحميل قائمة القارئين
                </Txt>
              </View>
            ) : (
              reciters.map((reciter) => {
                const active = reciter.id === selectedId
                const rowState = downloadStatus(reciter.id)
                const isReady = rowState?.status === 'ready'
                const busy = rowState?.status === 'downloading' || rowState?.status === 'queued' || rowState?.status === 'paused'
                const controls: { action: Parameters<typeof handleDownloadAction>[2]; label: string; icon: ReactNode }[] = []
                if (isReady) {
                  controls.push({
                    action: 'delete',
                    label: 'حذف الملف المحمل',
                    icon: <Trash2 size={15} color={colors.primary} />,
                  })
                } else if (rowState?.status === 'downloading' || rowState?.status === 'queued') {
                  controls.push({
                    action: 'pause',
                    label: 'إيقاف التحميل مؤقتًا',
                    icon: <Pause size={15} color={colors.primary} />,
                  })
                  controls.push({
                    action: 'cancel',
                    label: 'إلغاء التحميل',
                    icon: <X size={15} color={colors.primary} />,
                  })
                } else if (rowState?.status === 'paused') {
                  controls.push({
                    action: 'resume',
                    label: 'استئناف التحميل',
                    icon: <Play size={15} color={colors.primary} />,
                  })
                  controls.push({
                    action: 'cancel',
                    label: 'إلغاء التحميل',
                    icon: <X size={15} color={colors.primary} />,
                  })
                } else if (rowState?.status === 'error') {
                  controls.push({
                    action: 'retry',
                    label: 'إعادة محاولة التحميل',
                    icon: <RotateCcw size={15} color={colors.primary} />,
                  })
                  controls.push({
                    action: 'cancel',
                    label: 'إلغاء التحميل',
                    icon: <X size={15} color={colors.primary} />,
                  })
                } else {
                  controls.push({
                    action: 'download',
                    label: 'تحميل السورة للاستماع دون اتصال',
                    icon: <Download size={15} color={colors.primary} />,
                  })
                }

                return (
                  <View
                    key={reciter.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      marginBottom: 8,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colorWithAlpha(colors.primary, 0.06) : colors.card,
                    }}
                  >
                    <Pressable
                      onPress={() => handleSelect(reciter)}
                      style={({ pressed }) => ({
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        paddingVertical: 12,
                        paddingHorizontal: 12,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      {active ? <Check size={18} color={colors.primary} /> : <View style={{ width: 18 }} />}
                      <View style={{ flex: 1 }}>
                        <Txt
                          weight={active ? 'semibold' : 'medium'}
                          size="sm"
                          color={active ? colors.primary : colors.foreground}
                        >
                          {reciter.name}
                        </Txt>
                        <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 2 }}>
                          {isReady
                            ? `${surahLabel} محملة`
                            : rowState?.status === 'error'
                              ? `${surahLabel} · ${rowState.error ?? 'تعذّر التحميل'}`
                              : rowState?.status === 'paused'
                                ? `${surahLabel} · متوقف مؤقتًا`
                                : busy
                                  ? `${surahLabel} · جارٍ التحميل`
                                  : `${surahLabel} غير محملة`}
                        </Txt>
                      </View>
                    </Pressable>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8, gap: 2 }}>
                      {controls.map((control) => (
                        <Pressable
                          key={control.action}
                          onPress={() => handleDownloadAction(reciter, rowState, control.action)}
                          hitSlop={8}
                          accessibilityLabel={control.label}
                          style={({ pressed }) => ({
                            width: 30,
                            height: 30,
                            borderRadius: radius.full,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: colorWithAlpha(colors.primary, 0.08),
                            opacity: pressed ? 0.6 : 1,
                          })}
                        >
                          {control.icon}
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}
