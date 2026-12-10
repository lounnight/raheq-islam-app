/**
 * Compact Quran player.
 *
 * Ayah-level controls only: previous ayah, play/pause, next ayah, plus a
 * reciter picker. No seek bar — every jump uses real ayah timing from the
 * audio provider. Audio keeps playing in the background when this panel is
 * hidden.
 */

import {
  ListMusic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'

import {
  fetchReciters,
  getReciterName,
  goToNextAyah,
  goToPreviousAyah,
  pausePlayback,
  resume,
  switchReciterForPlayback,
  TOTAL_SURAHS,
  useQuranAudio,
} from './audio'
import { resolvePlayerControls } from './player-controls'
import { ReciterSelectionSheet } from './ReciterSelectionSheet'
import { colorWithAlpha, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

export type QuranAudioPlayerProps = {
  /** Hide the panel without stopping background playback. */
  onClose?: () => void
}

export function QuranAudioPlayer({ onClose }: QuranAudioPlayerProps) {
  const { colors } = useAppTheme()
  const audio = useQuranAudio()
  const [reciterSheetOpen, setReciterSheetOpen] = useState(false)
  const [reciterName, setReciterName] = useState(getReciterName(audio.reciter))

  useEffect(() => {
    let alive = true
    void fetchReciters()
      .then(() => { if (alive) setReciterName(getReciterName(audio.reciter)) })
      .catch(() => undefined)
    return () => { alive = false }
  }, [audio.reciter])

  const handleReciterChosen = useCallback((reciterId: string) => {
    setReciterSheetOpen(false)
    void switchReciterForPlayback(reciterId)
  }, [])

  const controls = useMemo(() => resolvePlayerControls({
    surah: audio.surah,
    activeAyah: audio.activeAyah,
    playing: audio.playing,
    timing: audio.timing,
    totalSurahs: TOTAL_SURAHS,
    sourceReady: audio.sourceReady,
  }), [audio.activeAyah, audio.playing, audio.sourceReady, audio.surah, audio.timing])

  const handlePlayPause = useCallback(() => {
    if (controls.playAction === 'pause') pausePlayback()
    else resume()
  }, [controls.playAction])

  if (!audio.surah) return null

  const { canGoNext, canGoPrevious } = controls

  return (
    <View
      style={{
        direction: 'rtl',
        marginHorizontal: 12,
        marginBottom: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: radius['2xl'],
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        shadowColor: '#000',
        shadowOpacity: 0.14,
        shadowRadius: 14,
        elevation: 7,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {/* First child sits on the right in the app's forced RTL layout. */}
        <Pressable
          onPress={() => setReciterSheetOpen(true)}
          hitSlop={8}
          accessibilityLabel="تغيير القارئ"
          style={({ pressed }) => ({
            width: 34,
            height: 34,
            borderRadius: radius.lg,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colorWithAlpha(colors.primary, 0.12),
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <ListMusic size={19} color={colors.primary} />
        </Pressable>

        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Txt size="sm" weight="semibold" numberOfLines={1}>
            {audio.surahName ?? `سورة ${audio.surah}`}
          </Txt>
          <Txt size="xs" color={colors.mutedForeground} numberOfLines={1}>
            {reciterName}
            {audio.activeAyah
              ? ` · الآية ${audio.activeAyah}`
              : audio.targetAyah
                ? ` · الانتقال إلى الآية ${audio.targetAyah}`
                : ''}
          </Txt>
        </View>

        {onClose ? (
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="إخفاء المشغّل">
            <X size={18} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, marginTop: 12 }}>
        <Pressable
          onPress={() => { void goToPreviousAyah() }}
          disabled={!canGoPrevious}
          hitSlop={8}
          accessibilityLabel={controls.previousLabel}
          style={({ pressed }) => ({
            padding: 6,
            opacity: !canGoPrevious ? 0.35 : pressed ? 0.6 : 1,
          })}
        >
          {/* RTL: "previous" advances to the right. */}
          <SkipForward size={22} color={colors.foreground} />
        </Pressable>

        <Pressable
          onPress={handlePlayPause}
          hitSlop={8}
          accessibilityLabel={controls.playLabel}
          style={({ pressed }) => ({
            width: 46,
            height: 46,
            borderRadius: 23,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {controls.playAction === 'pause' ? (
            <Pause size={20} color={colors.primaryForeground} />
          ) : (
            <Play size={20} color={colors.primaryForeground} style={{ transform: [{ scaleX: -1 }] }} />
          )}
        </Pressable>

        <Pressable
          onPress={() => { void goToNextAyah() }}
          disabled={!canGoNext}
          hitSlop={8}
          accessibilityLabel={controls.nextLabel}
          style={({ pressed }) => ({
            padding: 6,
            opacity: !canGoNext ? 0.35 : pressed ? 0.6 : 1,
          })}
        >
          {/* RTL: "next" advances to the left. */}
          <SkipBack size={22} color={colors.foreground} />
        </Pressable>
      </View>

      {audio.error ? (
        <Txt size="xs" color={colors.destructive} align="center" numberOfLines={2} style={{ marginTop: 8 }}>
          {audio.error}
        </Txt>
      ) : audio.notice ? (
        <Txt size="xs" color={colors.mutedForeground} align="center" numberOfLines={2} style={{ marginTop: 8 }}>
          {audio.notice}
        </Txt>
      ) : audio.isLoading ? (
        <Txt size="xs" color={colors.mutedForeground} align="center" style={{ marginTop: 8 }}>
          جارٍ التحميل...
        </Txt>
      ) : null}

      <ReciterSelectionSheet
        visible={reciterSheetOpen}
        surah={audio.surah}
        onClose={() => setReciterSheetOpen(false)}
        onChoose={handleReciterChosen}
        playOnChoose
        selectOnChoose={false}
      />
    </View>
  )
}
