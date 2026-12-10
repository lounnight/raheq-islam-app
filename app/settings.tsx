import { Bell, BookOpen, Clock3, Palette } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Pressable, Switch, View } from 'react-native'

import { AppShell } from '../src/app-shell'
import { colorWithAlpha, radius, useAppTheme, type ThemeMode } from '../src/theme'
import { Txt } from '../src/ui'

function SettingsCard({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={{
        gap: 16,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colorWithAlpha(colors.foreground, 0.1),
        backgroundColor: colors.card,
        padding: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.xl,
            backgroundColor: colors.muted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </View>
        <View style={{ flex: 1 }}>
          <Txt size="base" weight="semibold">
            {title}
          </Txt>
          <Txt size="sm" color={colors.mutedForeground} style={{ marginTop: 2 }}>
            {description}
          </Txt>
        </View>
      </View>
      {children}
    </View>
  )
}

function SwitchRow({
  title,
  description,
  value,
  onValueChange,
}: {
  title: string
  description: string
  value: boolean
  onValueChange: (value: boolean) => void
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Txt size="base" weight="medium">
          {title}
        </Txt>
        <Txt size="sm" color={colors.mutedForeground}>
          {description}
        </Txt>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.muted, true: colors.primary }}
      />
    </View>
  )
}

export default function SettingsScreen() {
  const { colors, themeMode, setThemeMode } = useAppTheme()
  const [quranAutoplay, setQuranAutoplay] = useState(true)
  const [showAnnouncements, setShowAnnouncements] = useState(true)
  const [hours12, setHours12] = useState(true)

  const themeOptions: { value: ThemeMode; label: string; description: string }[] = [
    { value: 'light', label: 'فاتح', description: 'واجهة واضحة' },
    { value: 'dark', label: 'داكن', description: 'واجهة داكنة' },
    { value: 'system', label: 'النظام', description: 'تلقائي' },
  ]

  return (
    <AppShell>
      <View style={{ maxWidth: 896, width: '100%', alignSelf: 'center', paddingBottom: 32 }}>
        <View style={{ gap: 24 }}>
          <SettingsCard
            icon={<Palette size={20} color={colors.mutedForeground} />}
            title="المظهر"
            description="اختر كيف تريد أن يظهر التطبيق."
          >
            <View style={{ gap: 12 }}>
              {themeOptions.map((option) => {
                const active = themeMode === option.value
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setThemeMode(option.value)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 12,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                      padding: 12,
                    }}
                  >
                    <View
                      style={{
                        marginTop: 2,
                        width: 16,
                        height: 16,
                        borderRadius: radius.full,
                        borderWidth: 1,
                        borderColor: active ? colors.primary : colors.input,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {active ? (
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: radius.full,
                            backgroundColor: colors.primary,
                          }}
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt size="base" weight="medium">
                        {option.label}
                      </Txt>
                      <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 2 }}>
                        {option.description}
                      </Txt>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          </SettingsCard>

          <SettingsCard
            icon={<BookOpen size={20} color={colors.mutedForeground} />}
            title="القرآن والتلاوة"
            description="ضبط سلوك التشغيل."
          >
            <SwitchRow
              title="متابعة السورة التالية تلقائيًا"
              description="عند انتهاء السورة الحالية، تستمر التلاوة تلقائيًا."
              value={quranAutoplay}
              onValueChange={setQuranAutoplay}
            />
          </SettingsCard>

          <SettingsCard
            icon={<Bell size={20} color={colors.mutedForeground} />}
            title="الإشعارات"
            description="تحكم في ظهور تحديثات التطبيق."
          >
            <SwitchRow
              title="إظهار أخبار التحديثات"
              description="عرض نافذة ما الجديد كلما أُضيفت تحديثات جديدة."
              value={showAnnouncements}
              onValueChange={setShowAnnouncements}
            />
          </SettingsCard>

          <SettingsCard
            icon={<Clock3 size={20} color={colors.mutedForeground} />}
            title="مواقيت الصلاة"
            description="اضبط صيغة عرض الأوقات."
          >
            <SwitchRow
              title="عرض الأوقات بصيغة 12 ساعة"
              description="تبديل بين 12 ساعة (ص/م) و24 ساعة."
              value={hours12}
              onValueChange={setHours12}
            />
          </SettingsCard>

        </View>
      </View>
    </AppShell>
  )
}
