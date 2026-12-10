import { MapPin, Settings2 } from 'lucide-react-native'
import { useState } from 'react'
import { useRouter } from 'expo-router'
import { Switch, View } from 'react-native'
import { AppShell } from '../src/app-shell'
import { usePrayer } from '../src/prayer-context'
import { PRAYER_KEYS, prayerLabels } from '../src/prayer-service'
import { useAppTheme } from '../src/theme'
import { Button, Card, Separator, Txt } from '../src/ui'

export default function PrayerScreen() {
  const { colors } = useAppTheme(); const prayer = usePrayer(); const router = useRouter(); const [settingsOpen] = useState(false); const setSettingsOpen = (_value: boolean) => router.push('/prayer-settings' as never)
  const update = (patch: any) => prayer.setSettings({ ...prayer.settings, ...patch })
  return <AppShell><View style={{ gap: 22, direction: 'rtl' }}>
    <View style={{ gap: 8 }}><Txt size="sm" color={colors.mutedForeground}>{prayer.location ? `${prayer.location.city}${prayer.location.country ? `، ${prayer.location.country}` : ''}` : prayer.status === 'loading' ? 'جاري تحديد الموقع...' : 'تعذر تحديد الموقع؛ فعّل الإذن ثم أعد المحاولة'}</Txt><View style={{ flexDirection: 'row', gap: 8 }}><Button size="sm" variant="outline" onPress={prayer.refresh}><MapPin size={15} color={colors.foreground} /><Txt size="xs">تحديد موقعي</Txt></Button><Button size="sm" variant="outline" onPress={() => setSettingsOpen(!settingsOpen)}><Settings2 size={15} color={colors.foreground} /><Txt size="xs">الإعدادات</Txt></Button></View></View>
    {settingsOpen ? <Card><View style={{ gap: 14 }}><Txt weight="semibold">إعدادات المواقيت</Txt><Separator /><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Txt size="sm">نظام 12 ساعة (ص / م)</Txt><Switch value={prayer.settings.hours12} onValueChange={(v) => update({ hours12: v })} trackColor={{ true: colors.primary }} /></View>{(['shafi', 'hanafi'] as const).map((m) => <Button key={m} size="sm" variant={prayer.settings.madhabOverride === m ? 'default' : 'outline'} onPress={() => update({ madhabOverride: m })}><Txt color={prayer.settings.madhabOverride === m ? colors.primaryForeground : colors.foreground}>{m === 'shafi' ? 'الجمهور' : 'الحنفي'}</Txt></Button>)}</View></Card> : null}
    <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary, padding: 20 }}><Txt size="sm" color={colors.primaryForeground}>الصلاة القادمة</Txt><Txt size="2xl" weight="bold" color={colors.primaryForeground} style={{ marginTop: 4 }}>صلاة {prayer.nextName}</Txt><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 16 }}><Txt size="4xl" weight="bold" color={colors.primaryForeground}>{prayer.countdown}</Txt><Txt size="xl" color={colors.primaryForeground}>{prayer.format(prayer.nextKey)}</Txt></View></Card>
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>{PRAYER_KEYS.map((key) => { const active = key === prayer.nextKey; return <View key={key} style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 8, backgroundColor: active ? colors.muted : 'transparent' }}><Txt size="base" weight={active ? 'semibold' : 'regular'}>{prayerLabels[key]}</Txt><Txt size="base" weight={active ? 'semibold' : 'regular'} color={active ? colors.foreground : colors.mutedForeground}>{prayer.format(key)}</Txt></View> })}</View>
  </View></AppShell>
}
