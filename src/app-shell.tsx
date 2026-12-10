import { usePathname, useRouter } from 'expo-router'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock3,
  Ellipsis,
  Flower2,
  Heart,
  Home,
  ListChecks,
  Moon,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react-native'
import { useState, type ComponentType } from 'react'
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { site } from './data'
import { radius, useAppTheme } from './theme'
import { Txt } from './ui'

type TabItem = {
  href: string
  label: string
  icon: ComponentType<{ size?: number; color?: string }>
}

const TAB_BAR_HEIGHT = 60

const MAIN_TABS: TabItem[] = [
  { href: '/', label: 'الرئيسية', icon: Home },
  { href: '/prayer', label: 'الصلاة', icon: Clock3 },
  { href: '/quran', label: 'القرآن', icon: BookOpen },
  { href: '/hadith', label: 'الأحاديث', icon: ScrollText },
]

const MORE_ITEMS: TabItem[] = [
  { href: '/adhkar', label: 'الأذكار', icon: Heart },
  { href: '/allah-names', label: 'أسماء الله الحسنى', icon: Flower2 },
  { href: '/questions', label: 'الأسئلة', icon: ListChecks },
  { href: '/hijri', label: 'التقويم الهجري', icon: CalendarDays },
  { href: '/settings', label: 'الإعدادات', icon: Settings },
  { href: '/privacy', label: 'سياسة الخصوصية', icon: ShieldCheck },
  { href: '/contributors', label: 'المساهمون', icon: Users },
]

const PAGE_TITLES: Record<string, string> = {
  '/quran': 'القرآن الكريم',
  '/hadith': 'الأحاديث',
  '/adhkar': 'الأذكار',
  '/allah-names': 'أسماء الله الحسنى',
  '/questions': 'الأسئلة',
  '/prayer': 'أوقات الصلاة',
  '/hijri': 'التقويم الهجري',
  '/settings': 'الإعدادات',
  '/privacy': 'سياسة الخصوصية',
  '/contributors': 'المساهمون',
}

// الصفحات الرئيسية للأقسام: تظهر في القائمة السفلية، لذلك لا تحتاج سهم رجوع.
const TOP_LEVEL_ROUTES = new Set([
  '/',
  '/prayer',
  '/quran',
  '/hadith',
  '/adhkar',
  '/allah-names',
  '/questions',
  '/hijri',
  '/settings',
  '/privacy',
  '/contributors',
])

function alphaColor(value: string, opacity: number): string {
  const hex = value.match(/^#([\da-f]{6})$/i)
  if (hex) {
    const channels = hex[1].match(/[\da-f]{2}/gi)!.map((channel) => Number.parseInt(channel, 16))
    return `rgba(${channels[0]},${channels[1]},${channels[2]},${opacity})`
  }
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/i)
  if (rgba) return `rgba(${rgba[1]},${rgba[2]},${rgba[3]},${Number(rgba[4]) * opacity})`
  return value
}

export function AppShell({
  children,
  title,
  showBack,
  showBottomMenu = true,
  scrollable = true,
  headerAccessory,
  onBack,
}: {
  children: React.ReactNode
  title?: string
  showBack?: boolean
  showBottomMenu?: boolean
  scrollable?: boolean
  headerAccessory?: React.ReactNode
  onBack?: () => void
}) {
  const { theme, toggleTheme, colors } = useAppTheme()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const isDark = theme === 'dark'
  const pathname = usePathname()
  const router = useRouter()
  const [moreOpen, setMoreOpen] = useState(false)

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' || pathname === '' : pathname.startsWith(href)

  const route = pathname.replace(/\/+$/, '') || '/'
  const isHome = route === '/'
  const shouldShowBack = showBack ?? !TOP_LEVEL_ROUTES.has(route)
  const pageTitle = title ?? PAGE_TITLES[route] ?? site.name
  const moreActive = MORE_ITEMS.some((item) => isActive(item.href))

  const openRoute = (href: string) => {
    setMoreOpen(false)
    router.push(href as never)
  }

  const goBack = () => {
    if (onBack) {
      onBack()
      return
    }
    try {
      if (router.canGoBack()) {
        router.back()
        return
      }
    } catch {
      // canGoBack is not available on web; fall back to the home page.
    }
    router.replace('/')
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {isHome ? (
        <View
          style={{
            borderBottomWidth: 1,
            borderBottomColor: alphaColor(colors.border, 0.7),
            backgroundColor: alphaColor(colors.background, 0.9),
            paddingHorizontal: 12,
            paddingTop: insets.top,
            zIndex: 20,
          }}
        >
          <View
            style={{
              minHeight: 64,
              flexDirection: 'row',
              direction: 'rtl',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <Pressable
              onPress={() => openRoute('/')}
              accessibilityLabel={site.name}
              style={{ flexDirection: 'row', direction: 'rtl', alignItems: 'center', gap: 8 }}
            >
              <Image
                source={require('../assets/logo2.png')}
                style={{ width: 36, height: 36, borderRadius: radius.xl }}
                resizeMode="cover"
              />
              <View>
                <Txt size="base" weight="bold">
                  {site.name}
                </Txt>
                {width >= 640 ? (
                  <Txt size="xs" color={colors.mutedForeground}>
                    {site.tagline}
                  </Txt>
                ) : null}
              </View>
            </Pressable>

            <View style={{ flexDirection: 'row', direction: 'rtl', alignItems: 'center', gap: 4 }}>
              <Pressable
                onPress={() => openRoute('/settings')}
                accessibilityLabel="الإعدادات"
                style={({ pressed }) => ({
                  width: 32,
                  height: 32,
                  borderRadius: radius.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.muted : 'transparent',
                })}
              >
                <Settings size={16} color={colors.foreground} />
              </Pressable>
              <Pressable
                onPress={toggleTheme}
                accessibilityLabel="تبديل المظهر"
                style={({ pressed }) => ({
                  width: 32,
                  height: 32,
                  borderRadius: radius.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.muted : 'transparent',
                })}
              >
                {isDark ? <Moon size={16} color={colors.foreground} /> : <Sun size={16} color={colors.foreground} />}
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <View
          style={{
            borderBottomWidth: 1,
            borderBottomColor: alphaColor(colors.border, 0.7),
            backgroundColor: alphaColor(colors.background, 0.9),
            paddingHorizontal: 12,
            paddingTop: insets.top,
            zIndex: 20,
          }}
        >
          <View
            style={{
              minHeight: 56,
              direction: 'rtl',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {shouldShowBack ? (
              <Pressable
                onPress={goBack}
                accessibilityLabel="رجوع"
                hitSlop={8}
                style={({ pressed }) => ({
                  position: 'absolute',
                  start: 0,
                  width: 36,
                  height: 36,
                  borderRadius: radius.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.muted : 'transparent',
                })}
              >
                <ArrowRight size={20} color={colors.foreground} />
              </Pressable>
            ) : null}
            <Txt
              size="base"
              weight="bold"
              align="center"
              numberOfLines={1}
              style={{ paddingHorizontal: shouldShowBack || headerAccessory ? 48 : 12 }}
            >
              {pageTitle}
            </Txt>
            {headerAccessory ? (
              <View style={{ position: 'absolute', start: shouldShowBack ? 44 : 12, flexDirection: 'row', alignItems: 'center' }}>
                {headerAccessory}
              </View>
            ) : null}
          </View>
        </View>
      )}

      {scrollable ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: showBottomMenu ? TAB_BAR_HEIGHT + insets.bottom + 24 : insets.bottom + 24,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 1280,
              alignSelf: 'center',
              paddingHorizontal: 16,
              paddingTop: 20,
              direction: 'rtl',
            }}
          >
            {children}
          </View>
        </ScrollView>
      ) : (
        <View
          style={{
            flex: 1,
            width: '100%',
            maxWidth: 1280,
            alignSelf: 'center',
            direction: 'rtl',
          }}
        >
          {children}
        </View>
      )}

      {showBottomMenu ? (
        <View
          style={{
            flexDirection: 'row',
            direction: 'rtl',
            borderTopWidth: 1,
            borderTopColor: alphaColor(colors.border, 0.7),
            backgroundColor: colors.card,
            paddingTop: 6,
            paddingBottom: insets.bottom + 6,
          }}
        >
          {MAIN_TABS.map((item) => {
            const Icon = item.icon
            const active = isActive(item.href)
            return (
              <Pressable
                key={item.href}
                onPress={() => openRoute(item.href)}
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => ({
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  paddingVertical: 4,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Icon size={22} color={active ? colors.primary : colors.mutedForeground} />
                <Txt
                  size="xs"
                  weight={active ? 'semibold' : 'regular'}
                  color={active ? colors.primary : colors.mutedForeground}
                  align="center"
                >
                  {item.label}
                </Txt>
              </Pressable>
            )
          })}

          <Pressable
            onPress={() => setMoreOpen(true)}
            accessibilityLabel="المزيد"
            accessibilityState={{ expanded: moreOpen, selected: moreActive }}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              paddingVertical: 4,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Ellipsis size={22} color={moreActive ? colors.primary : colors.mutedForeground} />
            <Txt
              size="xs"
              weight={moreActive ? 'semibold' : 'regular'}
              color={moreActive ? colors.primary : colors.mutedForeground}
              align="center"
            >
              المزيد
            </Txt>
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={moreOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setMoreOpen(false)}
      >
        <View style={{ flex: 1 }}>
          <Pressable
            onPress={() => setMoreOpen(false)}
            accessibilityLabel="إغلاق قائمة المزيد"
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' }}
          />
          <View
            style={{
              position: 'absolute',
              left: 12,
              right: 12,
              bottom: TAB_BAR_HEIGHT + insets.bottom + 12,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: '100%',
                maxWidth: 480,
                borderRadius: radius['2xl'],
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.popover,
                shadowColor: '#000000',
                shadowOpacity: 0.25,
                shadowRadius: 24,
                shadowOffset: { width: 0, height: 8 },
                elevation: 24,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  direction: 'rtl',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                }}
              >
                <Txt weight="semibold">المزيد</Txt>
                <Pressable
                  onPress={() => setMoreOpen(false)}
                  accessibilityLabel="إغلاق قائمة المزيد"
                  style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} color={colors.mutedForeground} />
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={{ padding: 8, gap: 2 }} style={{ maxHeight: 420 }}>
                {MORE_ITEMS.map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.href)
                  return (
                    <Pressable
                      key={item.href}
                      onPress={() => openRoute(item.href)}
                      accessibilityLabel={item.label}
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => ({
                        minHeight: 48,
                        flexDirection: 'row',
                        direction: 'rtl',
                        alignItems: 'center',
                        gap: 12,
                        borderRadius: radius.xl,
                        paddingHorizontal: 12,
                        backgroundColor: active ? colors.primary : pressed ? colors.muted : 'transparent',
                      })}
                    >
                      <Icon size={20} color={active ? colors.primaryForeground : colors.mutedForeground} />
                      <Txt
                        size="sm"
                        weight="medium"
                        color={active ? colors.primaryForeground : colors.mutedForeground}
                      >
                        {item.label}
                      </Txt>
                    </Pressable>
                  )
                })}
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}
