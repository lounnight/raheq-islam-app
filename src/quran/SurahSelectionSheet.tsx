/**
 * SurahSelectionSheet – polished mobile bottom sheet for selecting a Surah.
 *
 * Displays all 114 Surahs in a searchable, scrollable list with RTL layout,
 * Makki/Madani metadata, visual feedback for the active Surah, backdrop
 * dismissal, and slide open/close animation.
 */

import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { X, Search as SearchIcon, ChevronRight } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'

import { normalizeArabic, fetchSurahs } from './data'
import type { SurahMeta } from './types'
import { font, fontSize, radius, useAppTheme } from '../theme'
import { Txt } from '../ui'

type SurahSelectionSheetProps = {
  visible: boolean
  onClose: () => void
  onSelect: (surah: SurahMeta) => void
  activeSurahNumber?: number
}

export function SurahSelectionSheet({ visible, onClose, onSelect, activeSurahNumber }: SurahSelectionSheetProps) {
  const { colors } = useAppTheme()
  const insets = useSafeAreaInsets()
  const [surahs, setSurahs] = useState<SurahMeta[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    void fetchSurahs().then((data) => {
      if (alive) {
        setSurahs(data)
        setLoading(false)
      }
    })
    return () => { alive = false }
  }, [])

  const filtered = useMemo(() => {
    const q = normalizeArabic(query)
    if (!q) return surahs
    return surahs.filter((s) =>
      normalizeArabic(s.name).includes(q) ||
      normalizeArabic(s.englishName).includes(q) ||
      String(s.number).includes(q)
    )
  }, [surahs, query])

  const revelationLabel = (s: SurahMeta) => (s.revelationType === 'Meccan' ? 'مكية' : 'مدنية')

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        {/* Backdrop tap to dismiss */}
        <Pressable onPress={onClose} style={{ flex: 1 }} />

        {/* Bottom sheet card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.25,
            shadowRadius: 12,
            elevation: 24,
            maxHeight: '90%',
            width: '100%',
          }}
        >
          {/* Handle bar */}
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginVertical: 10 }} />

          {/* Header: title + close */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              paddingTop: 6,
              paddingBottom: 14,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <Txt weight="semibold" size="lg" color={colors.foreground}>
              اختيار سورة
            </Txt>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={22} color={colors.mutedForeground} strokeWidth={2} />
            </Pressable>
          </View>

          {/* Search field */}
          <View style={{ paddingHorizontal: 20, paddingVertical: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: colors.input,
                borderRadius: radius.lg,
                backgroundColor: colors.card,
                paddingHorizontal: 10,
              }}
            >
              <SearchIcon size={18} color={colors.mutedForeground} strokeWidth={1.5} />
              <TextInput
                placeholder="ابحث باسم السورة أو رقمها..."
                placeholderTextColor={colors.mutedForeground}
                value={query}
                onChangeText={setQuery}
                style={{
                  flex: 1,
                  height: 40,
                  color: colors.foreground,
                  fontFamily: font.regular,
                  fontSize: fontSize.sm,
                  textAlignVertical: 'center',
                }}
              />
            </View>
          </View>

          {/* Surah list */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) }}
          >
            {loading ? (
              <View style={{ padding: 30, alignItems: 'center' }} />
            ) : (
              filtered.map((surah) => {
                const isActive = activeSurahNumber === surah.number
                return (
                  <Pressable
                    key={surah.number}
                    onPress={() => {
                      onSelect(surah)
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 20,
                      paddingVertical: 13,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                      backgroundColor: isActive
                        ? colorWithAlphaSafe(colors.primary, 0.08)
                        : pressed
                        ? colors.secondary
                        : colors.card,
                    })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isActive ? colors.primary : colorWithAlphaSafe(colors.primary, 0.1),
                        }}
                      >
                        <Txt size="xs" weight="semibold" color={isActive ? colors.primaryForeground : colors.primary} align="center">
                          {surah.number}
                        </Txt>
                      </View>
                      <View>
                        <Txt weight="semibold" family="amiri" color={colors.foreground}>
                          سورة {surah.name}
                        </Txt>
                        <Txt size="xs" color={colors.mutedForeground}>
                          {revelationLabel(surah)} · {surah.numberOfAyahs} آية
                        </Txt>
                      </View>
                    </View>
                    <ChevronRight size={14} color={colors.mutedForeground} strokeWidth={1.5} />
                  </Pressable>
                )
              })
            )}
            {filtered.length === 0 && !loading && (
              <View style={{ padding: 30, alignItems: 'center' }}>
                <Txt color={colors.mutedForeground}>لا توجد نتائج</Txt>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

function colorWithAlphaSafe(value: string, opacity: number): string {
  const hex = value.match(/^#([\da-f]{6})$/i)
  if (hex) {
    const channels = hex[1].match(/[\da-f]{2}/gi)!.map((c) => Number.parseInt(c, 16))
    return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`
  }
  return value
}