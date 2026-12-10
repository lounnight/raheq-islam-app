import * as Clipboard from 'expo-clipboard'
import { ChevronLeft, Copy, Languages } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'

import { colorWithAlpha, font, radius, useAppTheme } from '../theme'
import { Badge, Txt } from '../ui'
import { collectionArabicName, gradeLabel, type Hadith } from './api'

export function HadithCard({
  hadith,
  onOpen,
  compact = false,
  style,
}: {
  hadith: Hadith
  onOpen?: () => void
  compact?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useAppTheme()
  const [showTranslation, setShowTranslation] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bookName = collectionArabicName(hadith.collection) || hadith.collectionName

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current)
  }, [])

  const copy = async () => {
    const text = [hadith.arabic, hadith.english ? `(${hadith.english})` : '', `${bookName} - ${hadith.number}`]
      .filter(Boolean)
      .join('\n\n')
    try {
      await Clipboard.setStringAsync(text)
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const grade = gradeLabel(hadith.grade)

  return (
    <View
      style={[
        {
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          padding: compact ? 16 : 20,
          gap: 14,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Badge variant="secondary">{bookName}</Badge>
          {grade ? (
            <View
              style={{
                borderRadius: radius.full,
                backgroundColor: colorWithAlpha(colors.primary, 0.1),
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <Txt size="xs" weight="medium" color={colors.primary} align="center">
                {grade}
              </Txt>
            </View>
          ) : null}
        </View>
        <Txt size="xs" color={colors.mutedForeground} style={{ fontVariant: ['tabular-nums'] }}>
          {hadith.number ? `حديث ${hadith.number}` : ''}
        </Txt>
      </View>

      <Txt
        family="amiri"
        size={compact ? 'lg' : 'xl'}
        lh={compact ? 34 : 40}
        style={{ lineHeight: compact ? 34 : 40, fontFamily: font.amiri }}
      >
        {hadith.arabic}
      </Txt>

      {hadith.english ? (
        <View style={{ gap: 8 }}>
          <Pressable
            onPress={() => setShowTranslation((visible) => !visible)}
            accessibilityRole="button"
            accessibilityLabel={showTranslation ? 'إخفاء الترجمة' : 'إظهار الترجمة'}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              alignSelf: 'flex-start',
              gap: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Languages size={14} color={colors.primary} />
            <Txt size="xs" weight="medium" color={colors.primary}>
              {showTranslation ? 'إخفاء الترجمة' : 'الترجمة الإنجليزية'}
            </Txt>
          </Pressable>
          {showTranslation ? (
            <Txt
              size="sm"
              lh={22}
              align="left"
              style={{ writingDirection: 'ltr', textAlign: 'left', lineHeight: 22 }}
            >
              {hadith.english}
            </Txt>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 12,
        }}
      >
        <Pressable
          onPress={() => void copy()}
          accessibilityRole="button"
          accessibilityLabel="نسخ الحديث"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <Copy size={14} color={colors.mutedForeground} />
          <Txt size="xs" color={copied ? colors.primary : colors.mutedForeground}>
            {copied ? 'تم النسخ' : 'نسخ'}
          </Txt>
        </Pressable>
        {onOpen ? (
          <Pressable
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel="عرض الحديث"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}
          >
            <Txt size="xs" weight="medium" color={colors.primary}>
              التفاصيل
            </Txt>
            <ChevronLeft size={14} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}
