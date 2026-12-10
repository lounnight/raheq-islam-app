import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  House,
  RotateCcw,
  Search,
  Share2,
  Volume2,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Animated,
  Easing,
  type GestureResponderHandlers,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { AppShell } from '../src/app-shell'
import { adhkarCategories, mainCategoryCards, matchesSearch, quranDuas, sunnahDuas } from '../src/adhkar-data'
import { IS_RTL } from '../src/rtl'
import { font, radius, useAppTheme } from '../src/theme'
import { Badge, Button, Separator, Txt } from '../src/ui'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

const SAVED_STORAGE_KEY = 'adhkar:saved:v1'

// يضع العنصر الأول دائمًا في اليمين (التطبيق RTL)
const RIGHT_FIRST = IS_RTL ? 'row' : 'row-reverse'
// محاذاة العمود نحو اليمين
const COL_RIGHT = IS_RTL ? 'flex-start' : 'flex-end'

type MainCategoryKey = 'adhkar' | 'sunnah' | 'quran'
type Screen = 'home' | 'adhkar-list' | 'adhkar-reader' | 'duas-sunnah' | 'duas-quran' | 'saved'
type SavedTab = 'adhkar' | 'duas'
type DuaSource = 'sunnah' | 'quran'
type DuaItem = (typeof sunnahDuas)[number]

// صفحات المحفوظات مرتّبة فعليًا: الأذكار على اليمين والأدعية على اليسار
const SAVED_PAGE_ORDER: SavedTab[] = IS_RTL ? ['adhkar', 'duas'] : ['duas', 'adhkar']
const savedPageOf = (tab: SavedTab) => (SAVED_PAGE_ORDER[0] === tab ? 0 : 1)
const savedTabOf = (page: number): SavedTab => SAVED_PAGE_ORDER[page <= 0 ? 0 : 1]

type SearchItem = {
  categoryTitle: string
  itemText: string
  itemIndex: number
  categoryId: string
}

function SearchField({
  value,
  onChange,
  placeholder,
  onClear,
  height = 40,
}: {
  value: string
  onChange: (text: string) => void
  placeholder: string
  onClear?: () => void
  height?: number
}) {
  const { colors } = useAppTheme()

  return (
    <View>
      <View
        style={{
          position: 'absolute',
          right: 12,
          top: 0,
          bottom: 0,
          justifyContent: 'center',
          zIndex: 1,
        }}
      >
        <Search size={16} color={colors.mutedForeground} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        scrollEnabled={false}
        multiline={false}
        numberOfLines={1}
        style={{
          width: '100%',
          height,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.input,
          backgroundColor:
            colors.background === '#0a0a0a' ? 'rgba(255,255,255,0.045)' : 'transparent',
          paddingRight: 40,
          paddingLeft: 40,
          fontSize: 14,
          fontFamily: font.regular,
          writingDirection: 'rtl',
          textAlign: 'right',
          color: colors.foreground,
        }}
      />
      {value ? (
        <Pressable
          onPress={onClear}
          style={{
            position: 'absolute',
            left: 12,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
            zIndex: 1,
          }}
          accessibilityLabel="محو البحث"
        >
          <RotateCcw size={14} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  )
}

function HeaderRow({ title, subtitle }: { title: string; subtitle?: string }) {
  const { colors } = useAppTheme()

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View />
        <View style={{ alignItems: 'flex-end' }}>
          <Txt size="sm" color={colors.mutedForeground}>
            {subtitle ?? 'الأذكار'}
          </Txt>
        </View>
      </View>
      <Txt size="3xl" weight="bold" style={{ letterSpacing: -0.5, width: '100%', textAlign: 'right' }}>
        {title}
      </Txt>
    </View>
  )
}

// زر الحفظ (علامة مرجعية) — يُستخدم في بطاقات الأدعية وقائمة المحفوظات
function SaveButton({
  saved,
  onPress,
  size = 36,
}: {
  saved: boolean
  onPress: () => void
  size?: number
}) {
  const { colors } = useAppTheme()

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel={saved ? 'إزالة من المحفوظات' : 'حفظ'}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: saved ? colors.primary : colors.border,
        backgroundColor: saved || pressed ? colors.muted : colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Bookmark
        size={Math.round(size * 0.48)}
        color={saved ? colors.primary : colors.foreground}
        fill={saved ? colors.primary : 'transparent'}
      />
    </Pressable>
  )
}

function DuaCard({
  dua,
  index,
  saved,
  onToggleSave,
  tag,
}: {
  dua: DuaItem
  index: number
  saved: boolean
  onToggleSave: () => void
  tag?: string
}) {
  const { colors } = useAppTheme()

  return (
    <View
      style={{
        borderRadius: radius['2xl'],
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: 18,
        gap: 12,
      }}
    >
      <View
        style={{
          flexDirection: RIGHT_FIRST,
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        {/* اليمين: الرقم + المصدر */}
        <View
          style={{
            flex: 1,
            flexDirection: RIGHT_FIRST,
            alignItems: 'flex-start',
            gap: 10,
            minWidth: 0,
          }}
        >
          <Badge variant="secondary">{index + 1}</Badge>
          <View style={{ flex: 1, alignItems: COL_RIGHT, minWidth: 0, gap: 4 }}>
            {tag ? (
              <Txt size="xs" weight="semibold" color={colors.primary} style={{ writingDirection: 'rtl' }}>
                {tag}
              </Txt>
            ) : null}
            {dua.reference ? (
              <Txt size="xs" color={colors.mutedForeground} style={{ writingDirection: 'rtl', flexShrink: 1 }}>
                {dua.reference}
              </Txt>
            ) : null}
          </View>
        </View>

        {/* اليسار: زر الحفظ */}
        <SaveButton saved={saved} onPress={onToggleSave} />
      </View>

      <Txt size="lg" lh={38} family="amiri" style={{ textAlign: 'center' }}>
        {dua.text}
      </Txt>
    </View>
  )
}

export default function AdhkarScreen() {
  const { colors, theme } = useAppTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [screen, setScreen] = useState<Screen>('home')
  const [readerFrom, setReaderFrom] = useState<'adhkar-list' | 'saved'>('adhkar-list')
  const [selectedMain, setSelectedMain] = useState<MainCategoryKey>('adhkar')
  const [selectedCategoryId, setSelectedCategoryId] = useState(adhkarCategories[3]?.id ?? adhkarCategories[0].id)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [categoryQuery, setCategoryQuery] = useState('')
  const [duaQuery, setDuaQuery] = useState('')
  const [countMap, setCountMap] = useState<Record<string, number>>({})
  const [savedAdhkar, setSavedAdhkar] = useState<Record<string, true>>({})
  const [savedDuas, setSavedDuas] = useState<Record<string, true>>({})
  const [savedTab, setSavedTab] = useState<SavedTab>('adhkar')
  const [savedLoaded, setSavedLoaded] = useState(false)

  // --- التنقل بين تبويبات المحفوظات (نقر أو سحب مثل التقويم الهجري) ---
  const savedTabRef = useRef<SavedTab>('adhkar')
  const [pageAnim] = useState(() => new Animated.Value(savedPageOf('adhkar')))
  const pageStart = useRef(savedPageOf('adhkar'))
  const pagerWRef = useRef(0)
  const [pagerWidth, setPagerWidth] = useState(0)
  const [savedMoving, setSavedMoving] = useState(false)
  const [paneH, setPaneH] = useState<{ duas: number; adhkar: number }>({ duas: 0, adhkar: 0 })

  const goToSavedTab = useCallback(
    (next: SavedTab) => {
      savedTabRef.current = next
      setSavedTab(next)
      setSavedMoving(true)
      Animated.spring(pageAnim, {
        toValue: savedPageOf(next),
        speed: 16,
        bounciness: 0,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setSavedMoving(false)
      })
    },
    [pageAnim],
  )

  const goToSavedRef = useRef(goToSavedTab)
  useEffect(() => {
    goToSavedRef.current = goToSavedTab
  }, [goToSavedTab])

  const [savedPanHandlers, setSavedPanHandlers] = useState<GestureResponderHandlers>({})
  useEffect(() => {
    const responder = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        pageStart.current = savedPageOf(savedTabRef.current)
        pageAnim.stopAnimation((value) => {
          pageStart.current = value
        })
        setSavedMoving(true)
      },
      onPanResponderMove: (_, g) => {
        const w = pagerWRef.current || 1
        const delta = (IS_RTL ? g.dx : -g.dx) / w
        pageAnim.setValue(Math.min(1.05, Math.max(-0.05, pageStart.current + delta)))
      },
      onPanResponderRelease: (_, g) => {
        const w = pagerWRef.current || 1
        const sign = IS_RTL ? 1 : -1
        const projected = pageStart.current + (sign * g.dx) / w + sign * g.vx * 0.25
        goToSavedRef.current(savedTabOf(Math.round(projected)))
      },
      onPanResponderTerminate: () => goToSavedRef.current(savedTabRef.current),
    })
    setSavedPanHandlers(responder.panHandlers)
  }, [pageAnim])

  // تحميل المحفوظات من التخزين المحلي عند فتح الشاشة
  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(SAVED_STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return
        const parsed = JSON.parse(raw) as { adhkar?: Record<string, true>; duas?: Record<string, true> }
        setSavedAdhkar(parsed.adhkar ?? {})
        setSavedDuas(parsed.duas ?? {})
      })
      .catch(() => {
        // Ignored
      })
      .finally(() => {
        if (!cancelled) setSavedLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // حفظ المحفوظات تلقائيًا عند أي تغيير (بعد اكتمال التحميل حتى لا نمسح البيانات القديمة)
  useEffect(() => {
    if (!savedLoaded) return
    AsyncStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify({ adhkar: savedAdhkar, duas: savedDuas })).catch(() => {
      // Ignored
    })
  }, [savedAdhkar, savedDuas, savedLoaded])
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [showExplanationModal, setShowExplanationModal] = useState(false)

  const selectedCategory =
    adhkarCategories.find((category) => category.id === selectedCategoryId) ?? adhkarCategories[0]

  const currentEntry = selectedCategory.items[selectedIndex] ?? selectedCategory.items[0]
  const currentKey = `${selectedCategory.id}:${selectedIndex}`
  const currentCount = countMap[currentKey] ?? 0
  const hasTarget = currentEntry && currentEntry.count > 0
  const target = hasTarget ? currentEntry.count : 1
  const isBookmarked = !!savedAdhkar[currentKey]

  const savedAdhkarCount = Object.keys(savedAdhkar).length
  const savedDuasCount = Object.keys(savedDuas).length
  const savedTotal = savedAdhkarCount + savedDuasCount

  // كل الأذكار في قائمة واحدة متسلسلة عبر الأقسام (آخر ذكر في القسم يتبعه أول ذكر في القسم التالي)
  const flatList = useMemo(
    () => adhkarCategories.flatMap((cat, ci) => cat.items.map((_, ii) => ({ ci, ii }))),
    [],
  )
  const categoryIndex = Math.max(0, adhkarCategories.findIndex((c) => c.id === selectedCategoryId))
  const flatPos = Math.max(0, flatList.findIndex((p) => p.ci === categoryIndex && p.ii === selectedIndex))

  // Refs for gesture and transitions
  const flatPosRef = useRef(flatPos)
  const flatLenRef = useRef(flatList.length)
  const lockRef = useRef(false)

  useEffect(() => {
    flatPosRef.current = flatPos
    flatLenRef.current = flatList.length
  }, [flatPos, flatList.length])

  const [translateX] = useState(() => new Animated.Value(0))
  const [progressAnim] = useState(() => new Animated.Value(0))

  const normalizedCategoryQuery = categoryQuery.trim()
  const normalizedDuaQuery = duaQuery.trim()

  const categoryMatches = useMemo<SearchItem[]>(() => {
    const query = normalizedCategoryQuery
    if (!query) return []

    const results: SearchItem[] = []
    for (const category of adhkarCategories) {
      const titleMatch = matchesSearch(category.title, query)
      if (titleMatch) {
        results.push({ categoryTitle: category.title, itemText: category.items[0]?.text ?? '', itemIndex: 0, categoryId: category.id })
      }

      category.items.forEach((item, index) => {
        if (matchesSearch(item.text, query)) {
          results.push({ categoryTitle: category.title, itemText: item.text, itemIndex: index, categoryId: category.id })
        }
      })
    }

    return results
  }, [normalizedCategoryQuery])

  const filteredCategories = useMemo(() => {
    if (!normalizedCategoryQuery) return adhkarCategories
    return adhkarCategories.filter((category) => {
      const titleMatch = matchesSearch(category.title, normalizedCategoryQuery)
      const textMatch = category.items.some((item) => matchesSearch(item.text, normalizedCategoryQuery))
      return titleMatch || textMatch
    })
  }, [normalizedCategoryQuery])

  // نحتفظ بالفهرس الأصلي لكل دعاء حتى يبقى مفتاح الحفظ ثابتًا حتى مع البحث
  const renderedDuas = useMemo(() => {
    const source = selectedMain === 'sunnah' ? sunnahDuas : quranDuas
    const all = source.map((dua, originalIndex) => ({ dua, originalIndex }))
    if (!normalizedDuaQuery) return all
    return all.filter(({ dua }) => {
      return (
        matchesSearch(dua.text, normalizedDuaQuery) ||
        (dua.reference ? matchesSearch(dua.reference, normalizedDuaQuery) : false)
      )
    })
  }, [normalizedDuaQuery, selectedMain])

  // المحفوظات: الأذكار (بترتيب الأقسام)
  const savedAdhkarList = useMemo(() => {
    const list: { key: string; category: (typeof adhkarCategories)[number]; index: number }[] = []
    for (const category of adhkarCategories) {
      category.items.forEach((_, index) => {
        const key = `${category.id}:${index}`
        if (savedAdhkar[key]) list.push({ key, category, index })
      })
    }
    return list
  }, [savedAdhkar])

  // المحفوظات: الأدعية (السنة ثم القرآن)
  const savedDuasList = useMemo(() => {
    const list: { key: string; source: DuaSource; index: number; dua: DuaItem }[] = []
    sunnahDuas.forEach((dua, index) => {
      const key = `sunnah:${index}`
      if (savedDuas[key]) list.push({ key, source: 'sunnah', index, dua })
    })
    quranDuas.forEach((dua, index) => {
      const key = `quran:${index}`
      if (savedDuas[key]) list.push({ key, source: 'quran', index, dua })
    })
    return list
  }, [savedDuas])

  const openCategory = (catId: string, index = 0, from: 'adhkar-list' | 'saved' = 'adhkar-list') => {
    setSelectedCategoryId(catId)
    setSelectedIndex(index)
    setReaderFrom(from)
    setScreen('adhkar-reader')
    setCategoryQuery('')
  }

  const springBack = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      stiffness: 260,
      damping: 28,
      mass: 1,
      useNativeDriver: true,
    }).start()
  }, [translateX])

  // dir = 1  -> الذكر التالي (السحب من اليسار إلى اليمين)
  // dir = -1 -> الذكر السابق (السحب من اليمين إلى اليسار)
  const navigate = useCallback(
    (dir: 1 | -1) => {
      if (lockRef.current) return

      const to = flatPosRef.current + dir
      if (to < 0 || to >= flatLenRef.current) {
        springBack()
        return
      }

      lockRef.current = true

      Animated.timing(translateX, {
        toValue: dir * width,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          lockRef.current = false
          return
        }
        flatPosRef.current = to
        const slot = flatList[to]
        // إعادة الضبط إلى 0 تتم في useLayoutEffect بنفس الإطار لتفادي أي وميض
        setSelectedCategoryId(adhkarCategories[slot.ci].id)
        setSelectedIndex(slot.ii)
      })
    },
    [flatList, springBack, translateX, width],
  )

  // بعد تغيّر الذكر الحالي: أعد الإزاحة للصفر (الذكر الجديد يصبح في المنتصف) وافتح القفل
  useLayoutEffect(() => {
    translateX.setValue(0)
    lockRef.current = false
  }, [selectedIndex, selectedCategoryId, translateX])

  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  useEffect(() => {
    if (screen === 'adhkar-reader') return
    lockRef.current = false
    translateX.setValue(0)
  }, [screen, translateX])

  const [panHandlers, setPanHandlers] = useState<GestureResponderHandlers>({})

  useEffect(() => {
    const responder = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        !lockRef.current &&
        Math.abs(gesture.dx) > 12 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => {
        // dx > 0 => التالي ، dx < 0 => السابق
        const noNext = flatPosRef.current === flatLenRef.current - 1 && gesture.dx > 0
        const noPrev = flatPosRef.current === 0 && gesture.dx < 0
        translateX.setValue(noNext || noPrev ? gesture.dx * 0.25 : gesture.dx)
      },
      onPanResponderRelease: (_, gesture) => {
        const dir: 1 | -1 = gesture.dx > 0 ? 1 : -1
        const to = flatPosRef.current + dir
        const valid = to >= 0 && to < flatLenRef.current
        const farEnough = Math.abs(gesture.dx) > width * 0.22
        const fastFlick = Math.abs(gesture.vx) > 0.5 && Math.abs(gesture.dx) > 24

        if (valid && (farEnough || fastFlick)) {
          navigateRef.current(dir)
        } else {
          springBack()
        }
      },
      onPanResponderTerminate: springBack,
    })
    setPanHandlers(responder.panHandlers)
  }, [springBack, translateX, width])

  const incrementCurrent = () => {
    if (lockRef.current) return
    setCountMap((current) => {
      const value = current[currentKey] ?? 0
      const nextValue = hasTarget ? Math.min(value + 1, target) : value + 1
      return { ...current, [currentKey]: nextValue }
    })
  }

  const resetCurrent = () => {
    setCountMap((current) => {
      const next = { ...current }
      delete next[currentKey]
      return next
    })
  }

  const handleShare = async () => {
    try {
      const message = `${currentEntry.text}\n\n${
        currentEntry.reference ?? currentEntry.notes ?? ''
      }\n\n- تطبيق رحيق الإسلام`
      await Share.share({ message })
    } catch {
      // Ignored
    }
  }

  // حفظ / إزالة الذكر الحالي في القارئ
  const toggleBookmark = () => {
    const willSave = !savedAdhkar[currentKey]
    setSavedAdhkar((current) => {
      const next = { ...current }
      if (willSave) next[currentKey] = true
      else delete next[currentKey]
      return next
    })
    Alert.alert(
      willSave ? 'تم الحفظ في المحفوظات' : 'تمت الإزالة من المحفوظات',
      willSave ? 'تمت إضافة هذا الذكر إلى قائمتك المحفوظة.' : 'تمت إزالة هذا الذكر من قائمتك المحفوظة.',
    )
  }

  const removeSavedAdhkar = (key: string) => {
    setSavedAdhkar((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const toggleSavedDua = (key: string) => {
    setSavedDuas((current) => {
      const next = { ...current }
      if (next[key]) delete next[key]
      else next[key] = true
      return next
    })
  }

  const toggleAudio = () => {
    setIsPlayingAudio((prev) => !prev)
  }

  // --- Screens ---

  const renderMainCard = ({
    key,
    title,
    subtitle,
    Icon,
    onPress,
  }: {
    key: string
    title: string
    subtitle: string
    Icon: typeof House
    onPress: () => void
  }) => (
    <Pressable
      key={key}
      onPress={onPress}
      style={({ pressed }) => ({
        borderRadius: radius['2xl'],
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.muted : colors.card,
        paddingHorizontal: 20,
        paddingVertical: 24,
        minHeight: 128,
        shadowColor: '#000',
        shadowOpacity: pressed ? 0.08 : 0.04,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: pressed ? 3 : 1,
      })}
    >
      <View
        style={{
          flexDirection: 'row-reverse',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
          minHeight: 80,
        }}
      >
        <ChevronLeft size={18} color={colors.mutedForeground} />
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14, flexShrink: 1 }}>
          <View style={{ alignItems: 'flex-start', flexShrink: 1 }}>
            <Txt size="lg" weight="semibold">
              {title}
            </Txt>
            <Txt size="sm" color={colors.mutedForeground} style={{ marginTop: 2 }}>
              {subtitle}
            </Txt>
          </View>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: radius.xl,
              backgroundColor: colors.muted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size={22} color={colors.foreground} />
          </View>
        </View>
      </View>
    </Pressable>
  )

  const mainSection = (
    <View style={{ gap: 28 }}>
      <View style={{ gap: 8 }}>
        <Txt size="base" color={colors.mutedForeground} style={{ width: '100%', textAlign: 'right' }}>
          اختر نوع القراءة وتابع أذكارك وادعيتك بسهولة.
        </Txt>
      </View>

      <View style={{ gap: 14 }}>
        {mainCategoryCards.map((item) => {
          const Icon = item.key === 'adhkar' ? House : item.key === 'sunnah' ? Search : ChevronLeft
          return renderMainCard({
            key: item.key,
            title: item.title,
            subtitle: item.subtitle,
            Icon,
            onPress: () => {
              if (item.key === 'adhkar') {
                setSelectedMain('adhkar')
                setScreen('adhkar-list')
              }
              if (item.key === 'sunnah') {
                setSelectedMain('sunnah')
                setScreen('duas-sunnah')
              }
              if (item.key === 'quran') {
                setSelectedMain('quran')
                setScreen('duas-quran')
              }
            },
          })
        })}

        {renderMainCard({
          key: 'saved',
          title: 'المحفوظات',
          subtitle:
            savedTotal > 0
              ? `${savedTotal} محفوظ (${savedAdhkarCount} أذكار، ${savedDuasCount} أدعية)`
              : 'الأذكار والأدعية التي حفظتها',
          Icon: Bookmark,
          onPress: () => setScreen('saved'),
        })}
      </View>
    </View>
  )

  const adhkarList = (
    <View style={{ gap: 24 }}>
      <HeaderRow title="الأذكار" subtitle="أذكار متنوعة" />

      <View style={{ gap: 12 }}>
        <SearchField
          value={categoryQuery}
          onChange={setCategoryQuery}
          placeholder="ابحث عن ذكر أو تصنيف..."
          onClear={() => setCategoryQuery('')}
        />

        <View style={{ gap: 10 }}>
          {filteredCategories.length === 0 ? (
            <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 30 }}>
              <Txt size="sm" color={colors.mutedForeground} align="center">
                لا توجد فئات مطابقة.
              </Txt>
            </View>
          ) : (
            filteredCategories.map((category) => (
              <Pressable
                key={category.id}
                onPress={() => openCategory(category.id, 0)}
                style={({ pressed }) => ({
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.muted : colors.card,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                })}
              >
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <ChevronLeft size={16} color={colors.mutedForeground} />
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <Txt size="base" weight="semibold" style={{ width: '100%', textAlign: 'right' }}>
                      {category.title}
                    </Txt>
                    <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 4, width: '100%', textAlign: 'right' }}>
                      {category.items.length} ذكرًا
                    </Txt>
                  </View>
                </View>
              </Pressable>
            ))
          )}
        </View>

        {normalizedCategoryQuery ? (
          <View style={{ gap: 10 }}>
            {categoryMatches.length === 0 ? (
              <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 30 }}>
                <Txt size="sm" color={colors.mutedForeground} align="center">
                  لا توجد نتائج مطابقة للبحث.
                </Txt>
              </View>
            ) : (
              categoryMatches.slice(0, 8).map((match, index) => (
                <Pressable
                  key={`${match.categoryId}-${match.itemIndex}-${index}`}
                  onPress={() => openCategory(match.categoryId, match.itemIndex)}
                  style={{
                    borderRadius: radius.xl,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    padding: 16,
                  }}
                >
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <Txt size="xs" color={colors.mutedForeground}>
                        {match.categoryTitle}
                      </Txt>
                      <Txt size="sm" style={{ marginTop: 4 }}>
                        {match.itemText.slice(0, 120)}
                      </Txt>
                    </View>
                    <Badge variant="secondary">{match.itemIndex + 1}</Badge>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        ) : null}
      </View>
    </View>
  )

  // شاشة المحفوظات
  const savedTabs: { key: SavedTab; label: string; count: number }[] = [
    { key: 'adhkar', label: 'الأذكار', count: savedAdhkarCount },
    { key: 'duas', label: 'الأدعية', count: savedDuasCount },
  ]

  const emptyBox = (message: string) => (
    <View
      style={{
        borderRadius: radius['2xl'],
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: 36,
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.full,
          backgroundColor: colors.muted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Bookmark size={24} color={colors.mutedForeground} />
      </View>
      <Txt size="sm" lh={24} color={colors.mutedForeground} align="center">
        {message}
      </Txt>
    </View>
  )

  const savedScreen = (
    <View style={{ gap: 22 }}>
      <HeaderRow title="المحفوظات" subtitle="قائمتك المحفوظة" />

      {/* التبويبات */}
      <View
        style={{
          flexDirection: RIGHT_FIRST,
          padding: 5,
          gap: 6,
          borderRadius: radius.full,
          backgroundColor: colors.muted,
        }}
      >
        {savedTabs.map((tab) => {
          const active = savedTab === tab.key
          return (
            <Pressable
              key={tab.key}
              onPress={() => goToSavedTab(tab.key)}
              style={{
                flex: 1,
                height: 44,
                borderRadius: radius.full,
                backgroundColor: active ? colors.card : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                shadowColor: '#000',
                shadowOpacity: active ? 0.08 : 0,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: active ? 2 : 0,
              }}
            >
              {tab.key === 'adhkar' ? (
                <House size={16} color={active ? colors.primary : colors.mutedForeground} />
              ) : (
                <Bookmark size={16} color={active ? colors.primary : colors.mutedForeground} />
              )}
              <Txt
                size="sm"
                weight={active ? 'bold' : 'regular'}
                color={active ? colors.foreground : colors.mutedForeground}
              >
                {tab.label}
              </Txt>
              <Badge variant="secondary">{tab.count}</Badge>
            </Pressable>
          )
        })}
      </View>

      {/* المحتوى: يتبع الإصبع ويظهر جزء من التبويب المجاور */}
      <View
        {...savedPanHandlers}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width
          pagerWRef.current = w
          setPagerWidth(w)
        }}
        style={{
          overflow: 'hidden',
          height: !savedMoving && paneH[savedTab] > 0 ? paneH[savedTab] : undefined,
          opacity: pagerWidth > 0 ? 1 : 0,
        }}
      >
        <Animated.View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            width: (pagerWidth || width - 32) * 2,
            transform: [
              {
                translateX: pageAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, (IS_RTL ? 1 : -1) * (pagerWidth || width - 32)],
                }),
              },
            ],
          }}
        >
          {SAVED_PAGE_ORDER.map((tab) => (
              <Animated.View
                key={tab}
                onLayout={(e) => {
                  const h = e.nativeEvent.layout.height
                  setPaneH((cur) => (Math.abs(cur[tab] - h) < 1 ? cur : { ...cur, [tab]: h }))
                }}
                style={{
                  width: pagerWidth || width - 32,
                  paddingBottom: 6,
                  opacity: pageAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: savedPageOf(tab) === 0 ? [1, 0.55] : [0.55, 1],
                    extrapolate: 'clamp',
                  }),
                  transform: [
                    {
                      scale: pageAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: savedPageOf(tab) === 0 ? [1, 0.94] : [0.94, 1],
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                }}
              >
          {tab === 'adhkar' ? (
            savedAdhkarList.length === 0 ? (
              emptyBox('ما حفظت أي ذكر للحين. اضغط على علامة الحفظ داخل الذكر عشان يظهر هنا.')
            ) : (
              <View style={{ gap: 12 }}>
                {savedAdhkarList.map(({ key, category, index }) => {
                  const text = category.items[index].text
                  return (
                    <Pressable
                      key={key}
                      onPress={() => openCategory(category.id, index, 'saved')}
                      style={({ pressed }) => ({
                        borderRadius: radius['2xl'],
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: pressed ? colors.muted : colors.card,
                        padding: 18,
                        gap: 12,
                        shadowColor: '#000',
                        shadowOpacity: 0.04,
                        shadowRadius: 10,
                        shadowOffset: { width: 0, height: 3 },
                        elevation: 1,
                      })}
                    >
                      <View
                        style={{
                          flexDirection: RIGHT_FIRST,
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        {/* اليمين: الرقم + القسم */}
                        <View
                          style={{
                            flex: 1,
                            flexDirection: RIGHT_FIRST,
                            alignItems: 'center',
                            gap: 10,
                            minWidth: 0,
                          }}
                        >
                          <Badge variant="secondary">{index + 1}</Badge>
                          <Txt
                            size="xs"
                            weight="semibold"
                            color={colors.primary}
                            style={{ flex: 1, writingDirection: 'rtl' }}
                          >
                            {category.title}
                          </Txt>
                        </View>

                        {/* اليسار: زر الحفظ */}
                        <SaveButton saved onPress={() => removeSavedAdhkar(key)} />
                      </View>

                      <Txt size="base" lh={32} family="amiri" style={{ textAlign: 'center' }}>
                        {text.length > 140 ? `${text.slice(0, 140)}...` : text}
                      </Txt>
                    </Pressable>
                  )
                })}
              </View>
            )
          ) : savedDuasList.length === 0 ? (
            emptyBox('ما حفظت أي دعاء للحين. اضغط على علامة الحفظ في بطاقة الدعاء عشان يظهر هنا.')
          ) : (
            <View style={{ gap: 12 }}>
              {savedDuasList.map(({ key, source, index, dua }) => (
                <DuaCard
                  key={key}
                  dua={dua}
                  index={index}
                  saved
                  onToggleSave={() => toggleSavedDua(key)}
                  tag={source === 'sunnah' ? 'دعاء من السنة' : 'دعاء من القرآن'}
                />
              ))}
            </View>
          )}
              </Animated.View>
          ))}
        </Animated.View>
      </View>
    </View>
  )

  // Subtle brand gradient colors for background
  const gradientStart = colors.background
  const gradientEnd = colors.card

  const getReference = (
    entry: (typeof selectedCategory.items)[number],
    categoryTitle: string,
    index: number,
  ) =>
    entry.reference ??
    entry.notes ??
    `رواه البخاري ومسلم في صحيحيهما من حديث أبي هريرة وحذيفة رضي الله عنهما (${categoryTitle} رقم ${index + 1})`

  const displayReference = getReference(currentEntry, selectedCategory.title, selectedIndex)

  const displayExplanation =
    currentEntry.explanation ??
    'شرح الذكر وفضله:\n\nيُسن للمسلم عند استحضار هذا الذكر استشعار عظمة الله تعالى ونعمته الجليلة وتجدد الحياة بعد النوم، فإن النوم وفاة صغرى كما قال سبحانه: ﴿وَهُوَ الَّذِي يَتَوَفَّاكُم بِاللَّيْلِ﴾، واليقظة بعث ونشور مصغّر يُذكّر بالمعاد الأكبر، واستفتاح اليوم بالحمد والتوحيد سبب للبركة والسكينة والحفظ من الشرور.'

  // Counter geometry
  const counterSize = 64
  const strokeWidth = 3.5
  const counterRadius = (counterSize - strokeWidth) / 2
  const counterCircumference = 2 * Math.PI * counterRadius

  const progressFraction = hasTarget && target > 0 ? Math.min(currentCount / target, 1) : 0

  // حلقة التقدم المتحركة: تتحرك بسلاسة عند كل ضغطة، وتُضبط مباشرة عند التنقل بين الأذكار
  const prevKeyRef = useRef(currentKey)
  useEffect(() => {
    if (prevKeyRef.current !== currentKey) {
      prevKeyRef.current = currentKey
      progressAnim.setValue(progressFraction)
      return
    }
    Animated.timing(progressAnim, {
      toValue: progressFraction,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [currentKey, progressFraction, progressAnim])

  const animatedDashoffset = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [counterCircumference, 0],
  })

  const renderCard = (pos: number) => {
    const slot = flatList[pos]
    if (!slot) return null
    const cardCategory = adhkarCategories[slot.ci]
    const index = slot.ii
    const entry = cardCategory.items[index]
    if (!entry) return null

    const offset = pos - flatPos // 1 = التالي ، -1 = السابق ، 0 = الحالي
    const isActive = offset === 0
    const isSectionStart = index === 0
    const key = `${cardCategory.id}:${index}`
    const count = countMap[key] ?? 0
    const hasT = entry.count > 0
    const tgt = hasT ? entry.count : 1
    const complete = hasT ? count >= tgt : false
    const frac = hasT ? Math.min(count / tgt, 1) : 0
    const staticDashoffset = counterCircumference * (1 - frac)
    const reference = getReference(entry, cardCategory.title, index)

    // التالي يظهر من اليسار والسابق من اليمين
    const baseOffset = -offset * width
    const cardX = Animated.add(translateX, baseOffset)

    const scaleRange =
      offset === 0
        ? { inputRange: [-width, 0, width], outputRange: [0.94, 1, 0.94] }
        : offset === 1
          ? { inputRange: [0, width], outputRange: [0.94, 1] }
          : { inputRange: [-width, 0], outputRange: [1, 0.94] }

    const cardScale = translateX.interpolate({ ...scaleRange, extrapolate: 'clamp' })

    return (
      <Animated.View
        key={key}
        pointerEvents={isActive ? 'auto' : 'none'}
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 16,
          right: 16,
          borderRadius: radius['3xl'],
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          overflow: 'hidden',
          transform: [{ translateX: cardX }, { scale: cardScale }],
          shadowColor: '#000',
          shadowOpacity: theme === 'dark' ? 0.35 : 0.06,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 4,
        }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 32,
            paddingBottom: 20,
            gap: 20,
            flexGrow: 1,
            justifyContent: 'center',
          }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={isActive}
        >
          {isSectionStart ? (
            <View style={{ alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 5,
                  borderRadius: radius.full,
                  backgroundColor: colors.muted,
                }}
              >
                <Txt size="xs" weight="semibold" color={colors.mutedForeground}>
                  بداية قسم
                </Txt>
              </View>
              <Txt size="lg" weight="bold" color={colors.primary} style={{ textAlign: 'center' }}>
                {cardCategory.title}
              </Txt>
            </View>
          ) : null}

          <View style={{ alignItems: 'center' }}>
            <Txt
              size="2xl"
              lh={46}
              family="amiri"
              style={{
                textAlign: 'center',
                writingDirection: 'rtl',
                letterSpacing: 0.3,
                color: colors.foreground,
              }}
            >
              {entry.text}
            </Txt>
          </View>

          <View style={{ width: '100%', alignItems: 'center', marginVertical: 4 }}>
            <View style={{ width: '60%', height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ alignItems: 'center', paddingHorizontal: 12 }}>
            <Txt
              size="xs"
              lh={20}
              color={colors.mutedForeground}
              style={{ textAlign: 'center', writingDirection: 'rtl' }}
            >
              {reference}
            </Txt>
          </View>
        </ScrollView>

        <View
          style={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 22,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.card,
            gap: 16,
          }}
        >
          <View
            style={{
              flexDirection: 'row-reverse',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 8,
            }}
          >
            {/* Audio */}
            <Pressable
              onPress={toggleAudio}
              accessibilityLabel="تشغيل الصوت"
              style={({ pressed }) => ({
                width: 48,
                height: 48,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: isActive && isPlayingAudio ? colors.primary : colors.border,
                backgroundColor:
                  isActive && isPlayingAudio ? colors.secondary : pressed ? colors.muted : colors.secondary,
                alignItems: 'center',
                justifyContent: 'center',
              })}
            >
              <Volume2 size={20} color={isActive && isPlayingAudio ? colors.primary : colors.foreground} />
            </Pressable>

            {/* Reset */}
            <Pressable
              onPress={resetCurrent}
              hitSlop={8}
              accessibilityLabel="إعادة تعيين العداد"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: radius.lg,
                backgroundColor: pressed ? colors.muted : 'transparent',
              })}
            >
              <RotateCcw size={14} color={colors.mutedForeground} />
              <Txt size="xs" color={colors.mutedForeground}>
                إعادة
              </Txt>
            </Pressable>

            {/* السبحة الصغيرة (العداد) مع الأنميشن */}
            <Pressable
              onPress={incrementCurrent}
              accessibilityLabel={`تكرار الذكر، تم ${count} من ${tgt}`}
              style={{
                width: counterSize,
                height: counterSize,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: counterSize,
                  height: counterSize,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Svg width={counterSize} height={counterSize} style={{ position: 'absolute' }}>
                  <Circle
                    cx={counterSize / 2}
                    cy={counterSize / 2}
                    r={counterRadius}
                    fill="transparent"
                    stroke={colors.border}
                    strokeWidth={strokeWidth}
                  />
                  {hasT && tgt > 0 ? (
                    isActive ? (
                      <AnimatedCircle
                        cx={counterSize / 2}
                        cy={counterSize / 2}
                        r={counterRadius}
                        fill="transparent"
                        stroke={colors.primary}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={counterCircumference}
                        strokeDashoffset={animatedDashoffset as unknown as number}
                        transform={`rotate(-90 ${counterSize / 2} ${counterSize / 2})`}
                      />
                    ) : (
                      <Circle
                        cx={counterSize / 2}
                        cy={counterSize / 2}
                        r={counterRadius}
                        fill="transparent"
                        stroke={colors.primary}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={counterCircumference}
                        strokeDashoffset={staticDashoffset}
                        transform={`rotate(-90 ${counterSize / 2} ${counterSize / 2})`}
                      />
                    )
                  ) : null}
                </Svg>

                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  {complete ? (
                    <Check size={18} color={colors.primary} />
                  ) : (
                    <Txt
                      size="lg"
                      weight="bold"
                      color={colors.primary}
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {count}
                    </Txt>
                  )}
                  <Txt
                    size="xs"
                    color={colors.mutedForeground}
                    style={{ fontSize: 10, fontVariant: ['tabular-nums'], marginTop: -2 }}
                  >
                    / {tgt}
                  </Txt>
                </View>
              </View>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setShowExplanationModal(true)}
            style={({ pressed }) => ({
              width: '100%',
              height: 48,
              borderRadius: radius.full,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.88 : 1,
              shadowColor: '#000',
              shadowOpacity: pressed ? 0.15 : 0.08,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 3,
            })}
          >
            <Txt size="base" weight="bold" color={colors.primaryForeground}>
              شرح الذكر
            </Txt>
          </Pressable>
        </View>
      </Animated.View>
    )
  }

  const adhkarReader = (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Brand Background Gradient */}
      <Svg
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        width="100%"
        height="100%"
      >
        <Defs>
          <LinearGradient id="screenBgGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={gradientStart} stopOpacity="1" />
            <Stop offset="100%" stopColor={gradientEnd} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#screenBgGradient)" />
      </Svg>

      {/* Top Header Bar */}
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: 16,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 44,
          }}
        >
          <Pressable
            onPress={() => setScreen(readerFrom)}
            accessibilityLabel="رجوع"
            hitSlop={12}
            style={({ pressed }) => ({
              width: 50,
              height: 50,
              borderRadius: radius.full,
              backgroundColor: pressed ? colors.muted : colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            })}
          >
            <ArrowRight size={22} color={colors.foreground} />
          </Pressable>

          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 12 }}>
            <Txt size="lg" weight="bold" style={{ textAlign: 'center' }}>
              {selectedCategory.title}
            </Txt>
            <Txt size="xs" color={colors.mutedForeground} style={{ marginTop: 2 }}>
              {selectedIndex + 1} من {selectedCategory.items.length}
            </Txt>
          </View>

          <View
            style={{
              width: 50,
              height: 50,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Txt size="sm" weight="bold" color={colors.primary}>
              {selectedIndex + 1}/{selectedCategory.items.length}
            </Txt>
          </View>
        </View>

        {/* Action Icons Row: Share + Bookmark */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 20,
            marginTop: 14,
          }}
        >
          <Pressable
            onPress={handleShare}
            accessibilityLabel="مشاركة الذكر"
            hitSlop={8}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: pressed ? colors.muted : colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOpacity: pressed ? 0.08 : 0.03,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            })}
          >
            <Share2 size={18} color={colors.foreground} />
          </Pressable>

          <Pressable
            onPress={toggleBookmark}
            accessibilityLabel={isBookmarked ? 'إزالة من المحفوظات' : 'حفظ الذكر'}
            hitSlop={8}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: isBookmarked ? colors.primary : colors.border,
              backgroundColor: isBookmarked ? colors.muted : pressed ? colors.muted : colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOpacity: pressed ? 0.08 : 0.03,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            })}
          >
            <Bookmark
              size={18}
              color={isBookmarked ? colors.primary : colors.foreground}
              fill={isBookmarked ? colors.primary : 'transparent'}
            />
          </Pressable>
        </View>
      </View>

      {/* منطقة البطاقات: السحب من اليسار إلى اليمين ينقلك للذكر التالي */}
      <View
        {...panHandlers}
        style={{
          flex: 1,
          marginBottom: insets.bottom + 12,
        }}
      >
        {renderCard(flatPos - 1)}
        {renderCard(flatPos + 1)}
        {renderCard(flatPos)}
      </View>

      {/* Explanation Modal */}
      <Modal
        visible={showExplanationModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowExplanationModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 520,
              maxHeight: '82%',
              borderRadius: radius['2xl'],
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              padding: 24,
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 20,
              elevation: 8,
              direction: 'rtl',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16,
              }}
            >
              <Txt size="lg" weight="bold">
                شرح الذكر وفضله
              </Txt>
              <Pressable
                onPress={() => setShowExplanationModal(false)}
                accessibilityLabel="إغلاق"
                hitSlop={8}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: radius.full,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.muted,
                }}
              >
                <X size={16} color={colors.foreground} />
              </Pressable>
            </View>

            <Separator style={{ marginBottom: 16 }} />

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ gap: 14 }}>
                <Txt
                  size="base"
                  family="amiri"
                  weight="bold"
                  color={colors.primary}
                  style={{ textAlign: 'center', lineHeight: 32 }}
                >
                  {currentEntry.text}
                </Txt>

                <View
                  style={{
                    backgroundColor: colors.muted,
                    borderRadius: radius.lg,
                    padding: 12,
                    marginVertical: 4,
                  }}
                >
                  <Txt size="xs" weight="semibold" color={colors.foreground} style={{ marginBottom: 4 }}>
                    المصدر والتخريج:
                  </Txt>
                  <Txt size="xs" lh={20} color={colors.mutedForeground}>
                    {displayReference}
                  </Txt>
                </View>

                <Txt size="sm" weight="semibold" style={{ marginTop: 6 }}>
                  المعنى والبيان:
                </Txt>
                <Txt size="sm" lh={26} color={colors.foreground}>
                  {displayExplanation}
                </Txt>
              </View>
            </ScrollView>

            <View style={{ marginTop: 20 }}>
              <Button
                title="إغلاق"
                onPress={() => setShowExplanationModal(false)}
                fullWidth
                style={{ height: 42, borderRadius: radius.full }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )

  const duaList = (
    <View style={{ gap: 22 }}>
      <HeaderRow
        title={selectedMain === 'sunnah' ? 'أدعية من السنة' : 'أدعية من القرآن'}
        subtitle={selectedMain === 'sunnah' ? 'دعاء مأثور' : 'آيات الدعاء'}
      />

      <SearchField
        value={duaQuery}
        onChange={setDuaQuery}
        placeholder={selectedMain === 'sunnah' ? 'ابحث في الأدعية...' : 'ابحث في الآيات...'}
        onClear={() => setDuaQuery('')}
      />

      {renderedDuas.length === 0 ? (
        <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 32 }}>
          <Txt size="sm" color={colors.mutedForeground} align="center">
            لا توجد نتائج مطابقة للبحث.
          </Txt>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {renderedDuas.map(({ dua, originalIndex }) => {
            const key = `${selectedMain}:${originalIndex}`
            return (
              <DuaCard
                key={key}
                dua={dua}
                index={originalIndex}
                saved={!!savedDuas[key]}
                onToggleSave={() => toggleSavedDua(key)}
              />
            )
          })}
        </View>
      )}
    </View>
  )

  if (screen === 'home') {
    return <AppShell><View style={{ gap: 32 }}>{mainSection}</View></AppShell>
  }

  if (screen === 'adhkar-list') {
    return (
      <AppShell title="الأذكار" showBack showBottomMenu={false} onBack={() => setScreen('home')}>
        <View style={{ gap: 24 }}>{adhkarList}</View>
      </AppShell>
    )
  }

  if (screen === 'adhkar-reader') {
    return adhkarReader
  }

  if (screen === 'saved') {
    return (
      <AppShell title="المحفوظات" showBack showBottomMenu={false} onBack={() => setScreen('home')}>
        <View style={{ gap: 24 }}>{savedScreen}</View>
      </AppShell>
    )
  }

  return (
    <AppShell
      title={selectedMain === 'sunnah' ? 'أدعية من السنة' : 'أدعية من القرآن'}
      showBack
      showBottomMenu={false}
      onBack={() => setScreen('home')}
    >
      <View style={{ gap: 24 }}>{duaList}</View>
    </AppShell>
  )
}
