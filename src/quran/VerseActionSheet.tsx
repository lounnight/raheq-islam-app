/**
 * Shared RTL verse action bottom sheet used by both the Mushaf reader and the
 * Quran hub. Every action is a native mobile control; no web-style dropdowns.
 */

import * as Clipboard from 'expo-clipboard'
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  ChevronRight,
  Headphones,
  ListChecks,
  MessageSquarePlus,
  Share2,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  View,
  useWindowDimensions,
} from 'react-native'

import { TafsirSelectionSheet } from './TafsirSelectionSheet'
import { ReciterSelectionSheet } from './ReciterSelectionSheet'
import type { QuranVerseText } from './types'
import { colorWithAlpha, quranMarkColors, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

export type VerseActionSheetProps = {
  visible: boolean
  verses: QuranVerseText[]
  surahName: (surah: number) => string
  saved: boolean
  note: string
  selectionMode?: boolean
  onClose: () => void
  onToggleBookmark: () => void
  /** Opens the standalone note dialog; this sheet never edits notes inline. */
  onOpenNote: () => void
  /** Opens playback with the reciter chosen in the modal. */
  onPlayAudio: (reciterId: string) => void
  onToggleSelectionMode?: () => void
}

export function VerseActionSheet({
  visible,
  verses,
  surahName,
  saved,
  note,
  selectionMode = false,
  onClose,
  onToggleBookmark,
  onOpenNote,
  onPlayAudio,
  onToggleSelectionMode,
}: VerseActionSheetProps) {
  const { colors, theme } = useAppTheme()
  const bookmarkColor = quranMarkColors.bookmark[theme]
  const noteColor = quranMarkColors.note[theme]
  const { height } = useWindowDimensions()
  const [showTafsirSheet, setShowTafsirSheet] = useState(false)
  const [showReciterSheet, setShowReciterSheet] = useState(false)
  const [copied, setCopied] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const actionMessageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const first = verses[0] ?? null
  const key = first ? `${first.surah_number}:${first.verse_number}` : 'closed'

  useEffect(() => {
    let alive = true
    void Promise.resolve().then(() => {
      if (!alive) return
      setShowTafsirSheet(false)
      setShowReciterSheet(false)
      setCopied(false)
      setActionMessage(null)
    })
    return () => { alive = false }
  }, [key, visible])

  useEffect(() => () => {
    if (actionMessageTimer.current) clearTimeout(actionMessageTimer.current)
  }, [])

  const showActionMessage = useCallback((text: string) => {
    setActionMessage(text)
    if (actionMessageTimer.current) clearTimeout(actionMessageTimer.current)
    actionMessageTimer.current = setTimeout(() => setActionMessage(null), 2200)
  }, [])

  if (!first) return null

  const location = verses.length === 1
    ? `سورة ${surahName(first.surah_number)} · الآية ${first.verse_number}`
    : `سورة ${surahName(first.surah_number)} · ${verses.length} آيات محددة`

  const shareText = verses
    .map((verse) => `﴿${verse.content}﴾ (${verse.verse_number})`)
    .join('\n')
    .concat(`\n— سورة ${surahName(first.surah_number)}`)

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(shareText)
      setCopied(true)
      showActionMessage('تم نسخ الآيات')
      setTimeout(() => setCopied(false), 1600)
    } catch {
      showActionMessage('تعذّر نسخ الآيات')
    }
  }

  const handleShare = async () => {
    try {
      await Share.share({ message: shareText })
    } catch (error) {
      // Share.share rejects when the user dismisses the sheet; only report real failures.
      const text = error instanceof Error ? error.message : ''
      if (!/cancel|abort/i.test(text)) showActionMessage('تعذّر مشاركة الآيات')
    }
  }

  const handleChooseReciter = (reciterId: string) => {
    setShowReciterSheet(false)
    onPlayAudio(reciterId)
  }

  return (
    <>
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
              maxHeight: Math.min(height * 0.86, 720),
              backgroundColor: colors.card,
              borderTopLeftRadius: radius['3xl'],
              borderTopRightRadius: radius['3xl'],
              borderWidth: 1,
              borderColor: colors.border,
              paddingTop: 10,
              paddingHorizontal: 18,
              paddingBottom: 18,
            }}
          >
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 }} />
            <Pressable onPress={onClose} hitSlop={10} style={{ position: 'absolute', top: 16, left: 18, zIndex: 2 }}>
              <X size={20} color={colors.mutedForeground} />
            </Pressable>

            <ScrollView style={{ maxHeight: height * 0.62 }} showsVerticalScrollIndicator={false}>
              <Txt family="amiri" size="lg" lh={38} style={{ lineHeight: 38, marginTop: 4 }}>
                {first.content}
              </Txt>
              {verses.length > 1 && (
                <Txt size="xs" color={colors.primary} style={{ marginTop: 4 }}>
                  + {verses.length - 1} آية أخرى محددة
                </Txt>
              )}
              <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 6 }}>{location}</Txt>
              {actionMessage ? (
                <Txt size="xs" weight="semibold" color={colors.primary} style={{ marginTop: 6 }}>
                  {actionMessage}
                </Txt>
              ) : null}

              <View style={{ marginTop: 16 }}>
                <ActionRow
                  icon={<Bookmark size={18} color={saved ? bookmarkColor : colors.foreground} />}
                  label={saved ? 'إزالة الحفظ' : 'حفظ الآية'}
                  labelColor={saved ? bookmarkColor : colors.foreground}
                  colors={colors}
                  onPress={onToggleBookmark}
                />
                <ActionRow
                  icon={<MessageSquarePlus size={18} color={noteColor} />}
                  label={note ? 'عرض/تعديل الملاحظة' : 'إضافة ملاحظة'}
                  labelColor={noteColor}
                  colors={colors}
                  onPress={onOpenNote}
                />
                <ActionRow
                  icon={<BookOpen size={18} color={colors.foreground} />}
                  label="التفسير"
                  colors={colors}
                  onPress={() => setShowTafsirSheet(true)}
                />
                <ActionRow
                  icon={<Headphones size={18} color={colors.foreground} />}
                  label="تشغيل التلاوة"
                  colors={colors}
                  onPress={() => setShowReciterSheet(true)}
                />
                <ActionRow
                  icon={copied ? <Check size={18} color={colors.primary} /> : <Copy size={18} color={colors.foreground} />}
                  label={copied ? 'تم النسخ' : 'نسخ'}
                  active={copied}
                  colors={colors}
                  onPress={() => void handleCopy()}
                />
                <ActionRow
                  icon={<Share2 size={18} color={colors.foreground} />}
                  label="مشاركة"
                  colors={colors}
                  onPress={() => void handleShare()}
                />
                {onToggleSelectionMode && (
                  <ActionRow
                    icon={<ListChecks size={18} color={selectionMode ? colors.primary : colors.foreground} />}
                    label={selectionMode ? 'إنهاء التحديد' : 'تحديد آيات متعددة'}
                    active={selectionMode}
                    colors={colors}
                    onPress={onToggleSelectionMode}
                  />
                )}
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

      <TafsirSelectionSheet
        visible={showTafsirSheet && visible}
        surah={first.surah_number}
        verse={first.verse_number}
        onClose={() => setShowTafsirSheet(false)}
      />
      <ReciterSelectionSheet
        visible={showReciterSheet && visible}
        surah={first.surah_number}
        onClose={() => setShowReciterSheet(false)}
        onChoose={handleChooseReciter}
      />
    </>
  )
}

function ActionRow({
  icon,
  label,
  active,
  labelColor,
  onPress,
  colors,
}: {
  icon: ReactNode
  label: string
  active?: boolean
  labelColor?: string
  onPress: () => void
  colors: ReturnType<typeof useAppTheme>['colors']
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 11,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: active ? colorWithAlpha(colors.primary, 0.06) : colors.background,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon}
        <Txt size="sm" weight="medium" color={labelColor ?? (active ? colors.primary : colors.foreground)}>
          {label}
        </Txt>
      </View>
      <Txt size="sm" color={colors.mutedForeground}>
        <ChevronRight size={14} color={colors.mutedForeground} />
      </Txt>
    </Pressable>
  )
}
