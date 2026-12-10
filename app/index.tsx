import { useRouter } from 'expo-router'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Clock3,
  Flower2,
  Heart,
  ListChecks,
  MapPin,
  ScrollText,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { AppShell } from '../src/app-shell'
import { quickAccess } from '../src/data'
import { collectionArabicName } from '../src/hadith/api'
import { useDailyHadith } from '../src/hadith/hooks'
import { PRAYER_KEYS, prayerLabels } from '../src/prayer-service'
import { usePrayer } from '../src/prayer-context'
import { colorWithAlpha, radius, useAppTheme } from '../src/theme'
import { Button, SectionHeading, Txt } from '../src/ui'

const QUICK_ICONS: Record<string, typeof BookOpen> = {
  quran: BookOpen,
  hadith: ScrollText,
  adhkar: Heart,
  allah: Flower2,
  questions: ListChecks,
  prayer: Clock3,
  hijri: CalendarDays,
}

const QUICK_SUBS: Record<string, string> = {
  quran: 'اقرأ وتدبر',
  hadith: 'من السنة النبوية',
  adhkar: 'حصّن يومك',
  allah: 'اسماء الله الحسنى',
  questions: 'الاسئلة',
  prayer: 'مواقيت مدينتك',
  hijri: 'استعرض التاريخ الهجري وحوّل بين التواريخ',
}

export default function HomeScreen() {
  const { colors } = useAppTheme()
  const router = useRouter()
  const prayer = usePrayer()

  const [gregorianDateStr] = useState(() =>
    new Date().toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
  )
  const [hijriDateStr] = useState('15 شوال 1447 هـ')

  const { hadith: todayHadith } = useDailyHadith()
  const nextPrayer = prayer.nextName
  const mutedCard = colorWithAlpha(colors.muted, 0.5)

  const card = {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: 24,
  } as const

  return (
    <AppShell>
      <View style={{ gap: 32 }}>
        {/* Welcome */}
        <View style={{ gap: 20 }}>
          <View>
            <Txt size="sm" color={colors.mutedForeground} style={{ marginBottom: 8, textAlign: 'right' }}>
              {hijriDateStr || '\u00A0'}
            </Txt>
            <Txt size="3xl" weight="bold" style={{ letterSpacing: -0.5, textAlign: 'right' }}>
              السلام عليكم
            </Txt>
            <Txt size="base" color={colors.mutedForeground} style={{ marginTop: 8, textAlign: 'right' }}>
              مرحبًا بك في رحيق الإسلام، نرجو لك يومًا مباركًا.
            </Txt>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 8,
              alignSelf: 'flex-start',
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <CalendarDays size={20} color={colors.mutedForeground} />
            <Txt size="sm" style={{ textAlign: 'right', writingDirection: 'rtl' }}>
              {gregorianDateStr || '\u00A0'}
            </Txt>
          </View>
        </View>

        {/* Prayer */}
        <View style={{ gap: 20 }}>
          <View style={card}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexShrink: 1, alignItems: 'flex-start' }}>
                <Txt size="sm" color={colors.mutedForeground} style={{ textAlign: 'right', width: '100%' }}>
                  الصلاة القادمة
                </Txt>
                <Txt size="2xl" weight="bold" style={{ marginTop: 8, textAlign: 'right', width: '100%' }}>
                  صلاة {nextPrayer}
                </Txt>
                <Txt
                  size="sm"
                  color={colors.mutedForeground}
                  style={{ marginTop: 4, textAlign: 'right', writingDirection: 'rtl', width: '100%' }}
                >
                  متبقي على الأذان
                </Txt>
              </View>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius.xl,
                  backgroundColor: colors.muted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clock3 size={16} color={colors.foreground} />
              </View>
            </View>

            <View
              style={{
                marginTop: 24,
                flexDirection: 'row',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
              }}
            >
              <Txt
                size="4xl"
                weight="semibold"
                style={{ letterSpacing: 1, fontVariant: ['tabular-nums'], textAlign: 'right' }}
              >
                {prayer.countdown}
              </Txt>
              <Txt size="2xl" weight="semibold" style={{ textAlign: 'right' }}>
                {prayer.format(prayer.nextKey)}
              </Txt>
            </View>

            <View
              style={{
                marginTop: 20,
                height: 8,
                borderRadius: radius.full,
                backgroundColor: colors.muted,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  height: '100%',
                  width: '65%',
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                }}
              />
            </View>

            <View
              style={{
                marginTop: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <MapPin size={14} color={colors.mutedForeground} />
              <Txt size="xs" color={colors.mutedForeground}>
                {prayer.location?.city ? `${prayer.location.city}${prayer.location.country ? `، ${prayer.location.country}` : ''}` : 'يتم تحديد موقعك تلقائيًا'}
              </Txt>
            </View>
          </View>

          <View style={card}>
            <SectionHeading
              title="مواقيت اليوم"
              action="المزيد"
              onAction={() => router.push('/prayer' as never)}
            />
            <View style={{ gap: 4 }}>
                {PRAYER_KEYS.filter((key) => key !== 'sunrise').map((key) => (
                  <View
                    key={key}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: radius.lg,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      backgroundColor: key === prayer.nextKey ? colors.muted : 'transparent',
                    }}
                  >
                    <Txt size="sm" style={{ textAlign: 'right' }}>{prayerLabels[key]}</Txt>
                    <Txt
                      size="sm"
                      weight={key === prayer.nextKey ? 'semibold' : 'regular'}
                      color={key === prayer.nextKey ? colors.foreground : colors.mutedForeground}
                      style={{ fontVariant: ['tabular-nums'], textAlign: 'right' }}
                    >
                      {prayer.format(key)}
                    </Txt>
                  </View>
                ))}
            </View>
          </View>
        </View>

        {/* Quick access */}
        <View>
          <SectionHeading title="وصول سريع" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {quickAccess.map((item) => {
              const Icon = QUICK_ICONS[item.key] ?? BookOpen
              return (
                <Pressable
                  key={item.key}
                  onPress={() => router.push(item.route as never)}
                  style={({ pressed }) => ({
                    width: '48%',
                    flexGrow: 1,
                    borderRadius: radius.xl,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: pressed ? colors.muted : colors.card,
                    padding: 16,
                    alignItems: 'flex-start',
                  })}
                >
                  <Icon size={24} color={colors.mutedForeground} style={{ marginBottom: 32 }} />
                  <Txt
                    size="base"
                    weight="bold"
                    style={{ textAlign: 'right', writingDirection: 'rtl', width: '100%' }}
                  >
                    {item.title}
                  </Txt>
                  <Txt
                    size="xs"
                    color={colors.mutedForeground}
                    style={{ marginTop: 4, textAlign: 'right', writingDirection: 'rtl', width: '100%' }}
                    numberOfLines={2}
                  >
                    {QUICK_SUBS[item.key] ?? item.subtitle}
                  </Txt>
                </Pressable>
              )
            })}
          </View>
        </View>

        {/* Hadith + last reading */}
        <View style={{ gap: 20 }}>
          <View style={card}>
            <SectionHeading
              title="الحديث اليوم"
              action="المزيد"
              onAction={() => router.push('/hadith' as never)}
            />
            <Txt
              family="amiri"
              size="lg"
              lh={38}
              style={{ textAlign: 'right', writingDirection: 'rtl', lineHeight: 38 }}
            >
              {todayHadith.arabic}
            </Txt>
            <View
              style={{
                marginTop: 20,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 16,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt size="sm" color={colors.mutedForeground} numberOfLines={1}>
                  {collectionArabicName(todayHadith.collection) || todayHadith.collectionName}
                </Txt>
                <View
                  style={{
                    borderRadius: radius.full,
                    backgroundColor:
                    colorWithAlpha(colors.primary, 0.1),
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                  }}
                >
                  <Txt size="xs" weight="medium" color={colors.primary}>
                    {todayHadith.grade}
                  </Txt>
                </View>
              </View>
              <Txt size="sm" color={colors.mutedForeground}>
                حديث رقم {todayHadith.number}
              </Txt>
            </View>
          </View>

          <View style={card}>
            <SectionHeading
              title="آخر قراءة"
              action="المصحف"
              onAction={() => router.push('/quran' as never)}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: radius.xl,
                  backgroundColor: colors.muted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Txt size="xl" weight="semibold" style={{ textAlign: 'right' }}>
                  1
                </Txt>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <Txt size="base" weight="semibold" family="amiri" style={{ textAlign: 'right', width: '100%' }}>
                  سورة الفاتحة
                </Txt>
                <Txt size="sm" color={colors.mutedForeground} style={{ marginTop: 4, textAlign: 'right', width: '100%' }}>
                  ابدأ رحلتك مع القرآن الكريم
                </Txt>
                <View
                  style={{
                    marginTop: 12,
                    width: '100%',
                    height: 6,
                    borderRadius: radius.full,
                    backgroundColor: colors.muted,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      width: '0%',
                      borderRadius: radius.full,
                      backgroundColor: colors.primary,
                    }}
                  />
                </View>
              </View>
              <Button
                variant="outline"
                size="icon"
                accessibilityLabel="ابدأ القراءة"
                onPress={() => router.push('/quran' as never)}
              >
                <ArrowLeft size={16} color={colors.foreground} />
              </Button>
            </View>
          </View>
        </View>

        {/* Daily wird */}
        <View
          style={{
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: mutedCard,
            padding: 24,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Heart size={16} color={colors.foreground} />
            </View>
            <View style={{ flexShrink: 1, alignItems: 'flex-start' }}>
              <Txt size="base" weight="medium" style={{ textAlign: 'right', width: '100%' }}>
                وردك اليوم
              </Txt>
              <Txt
                size="sm"
                color={colors.mutedForeground}
                style={{ marginTop: 4, textAlign: 'right', width: '100%' }}
              >
                اجعل لسانك رطبًا بذكر الله
              </Txt>
            </View>
            <Button
              variant="outline"
              size="lg"
              title="ابدأ الآن"
              style={{ marginStart: 'auto' }}
              onPress={() => router.push('/adhkar' as never)}
            />
          </View>
        </View>
      </View>
    </AppShell>
  )
}
