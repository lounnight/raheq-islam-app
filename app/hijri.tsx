import {
  CalendarDays,
  CalendarSearch,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Repeat,
} from 'lucide-react-native'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  type LayoutChangeEvent,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'

import { AppShell } from '../src/app-shell'
import {
  GREGORIAN_MONTHS,
  GREGORIAN_YEAR_RANGE,
  HIJRI_MONTHS,
  HIJRI_YEAR_RANGE,
  WEEK_DAYS,
  WEEK_DAYS_SHORT,
  type YMD,
  formatGregorian,
  formatHijri,
  gregorianSpanOfHijriMonth,
  gregorianToHijri,
  gregorianToJdn,
  hijriMonthLength,
  hijriToJdn,
  isValidGregorian,
  isValidHijri,
  jdnToGregorian,
  jdnToHijri,
  jdnWeekday,
  todayGregorian,
  toWesternDigits,
  usesUmmAlQura,
} from '../src/hijri-date'
import { IS_RTL } from '../src/rtl'
import { radius, useAppTheme } from '../src/theme'
import { Button, Txt } from '../src/ui'

type Direction = 'g2h' | 'h2g'
type TodayInfo = { gregorian: YMD; jdn: number; hijri: YMD; weekday: number }
type ConverterResult =
  | { error: string }
  | { main: string; weekday: string | undefined; jdn: number; hijri: YMD; gregorian: YMD }

// ---------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (next: T) => void
  options: { key: T; label: string }[]
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        padding: 4,
        gap: 4,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.muted,
      }}
    >
      {options.map((option) => {
        const active = option.key === value
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 10,
              borderRadius: radius.lg,
              backgroundColor: active ? colors.card : 'transparent',
              borderWidth: active ? 1 : 0,
              borderColor: colors.border,
            }}
          >
            <Txt size="sm" weight={active ? 'bold' : 'medium'} color={active ? colors.foreground : colors.mutedForeground}>
              {option.label}
            </Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

function MonthSelect({
  label,
  names,
  value,
  onChange,
}: {
  label: string
  names: string[]
  value: number
  onChange: (month: number) => void
}) {
  const { colors } = useAppTheme()
  const [open, setOpen] = useState(false)
  const selected = Math.min(names.length, Math.max(1, value))

  return (
    <View>
      <Txt size="xs" color={colors.mutedForeground} style={{ marginBottom: 6 }}>
        {label}
      </Txt>
      <Pressable
        onPress={() => setOpen((current) => !current)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${names[selected - 1]}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 48,
          paddingHorizontal: 12,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.muted,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Txt size="sm" weight="medium">
          {names[selected - 1]}
        </Txt>
        <ChevronDown size={16} color={colors.mutedForeground} />
      </Pressable>
      {open ? (
        <View
          style={{
            marginTop: 4,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
            overflow: 'hidden',
          }}
        >
          <ScrollView
            nestedScrollEnabled
            bounces={false}
            style={{ height: 220 }}
            contentContainerStyle={{ paddingVertical: 2 }}
          >
            {names.map((name, index) => {
              const month = index + 1
              const active = month === selected
              return (
                <Pressable
                  key={name}
                  onPress={() => {
                    onChange(month)
                    setOpen(false)
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    backgroundColor: active || pressed ? colors.muted : 'transparent',
                  })}
                >
                  <Txt size="sm" weight={active ? 'bold' : 'regular'} color={active ? colors.primary : colors.foreground}>
                    {name}
                  </Txt>
                  {active ? <Check size={16} color={colors.primary} /> : null}
                </Pressable>
              )
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  )
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
}: {
  label: string
  value: string
  onChangeText: (text: string) => void
  placeholder: string
  maxLength: number
}) {
  const { colors } = useAppTheme()
  return (
    <View style={{ flex: 1 }}>
      <Txt size="xs" color={colors.mutedForeground} style={{ marginBottom: 6 }}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={(text) => onChangeText(toWesternDigits(text).replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        textAlign="center"
        style={{
          height: 48,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.muted,
          color: colors.foreground,
          fontSize: 18,
          fontWeight: '600',
        }}
      />
    </View>
  )
}

// ---------------------------------------------------------------------------
// Browser-style tab strip (the active pill follows the swipe)
// ---------------------------------------------------------------------------

function TabStrip({
  progress,
  index,
  onSelect,
}: {
  progress: Animated.Value
  index: number
  onSelect: (index: number) => void
}) {
  const { colors } = useAppTheme()
  const [width, setWidth] = useState(0)
  const pillWidth = Math.max(0, (width - 8) / 2)
  const direction = IS_RTL ? -1 : 1

  const items: { label: string; icon: (color: string) => ReactNode }[] = [
    { label: 'التقويم', icon: (color) => <CalendarDays size={16} color={color} /> },
    { label: 'تحويل التاريخ', icon: (color) => <Repeat size={16} color={color} /> },
  ]

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: radius.xl,
        backgroundColor: colors.muted,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            start: 4,
            width: pillWidth,
            borderRadius: radius.lg,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, direction * pillWidth] }) },
            ],
          }}
        />
      ) : null}

      {items.map((item, itemIndex) => {
        const active = itemIndex === index
        const color = active ? colors.foreground : colors.mutedForeground
        return (
          <Pressable
            key={item.label}
            onPress={() => onSelect(itemIndex)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 10,
            }}
          >
            {item.icon(color)}
            <Txt size="sm" weight={active ? 'bold' : 'medium'} color={color}>
              {item.label}
            </Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function HijriScreen() {
  const { colors } = useAppTheme()

  const today = useMemo<TodayInfo>(() => {
    const gregorian = todayGregorian()
    const jdn = gregorianToJdn(gregorian)
    return { gregorian, jdn, hijri: jdnToHijri(jdn), weekday: jdnWeekday(jdn) }
  }, [])

  // Calendar state lives here so the converter can jump into the calendar.
  const [view, setView] = useState({ year: today.hijri.year, month: today.hijri.month })
  const [selectedDay, setSelectedDay] = useState<number>(today.hijri.day)
  const [seed, setSeed] = useState<{ direction: Direction; date: YMD; nonce: number } | null>(null)
  const seedNonce = useRef(0)

  // ----- pager (swipe between tabs) -----
  const [progress] = useState(() => new Animated.Value(0))
  const [index, setIndex] = useState(0)
  const [moving, setMoving] = useState(false)
  const [pagerWidth, setPagerWidth] = useState(0)
  const [heights, setHeights] = useState<[number, number]>([0, 0])

  const indexRef = useRef(0)
  const widthRef = useRef(0)
  const startRef = useRef(0)
  const goTo = (next: number) => {
    const target = Math.min(1, Math.max(0, next))
    indexRef.current = target
    setIndex(target)
    setMoving(true)
    Animated.spring(progress, {
      toValue: target,
      useNativeDriver: true,
      speed: 16,
      bounciness: 0,
    }).start(() => setMoving(false))
  }
  const goToRef = useRef(goTo)
  useEffect(() => {
    goToRef.current = goTo
  })

  // Gesture callbacks are invoked after render; their ref reads are event-time reads.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        startRef.current = indexRef.current
        progress.stopAnimation((value) => {
          startRef.current = value
        })
        setMoving(true)
      },
      onPanResponderMove: (_, g) => {
        const width = widthRef.current || 1
        const delta = (IS_RTL ? g.dx : -g.dx) / width
        progress.setValue(Math.min(1.05, Math.max(-0.05, startRef.current + delta)))
      },
      onPanResponderRelease: (_, g) => {
        const width = widthRef.current || 1
        const sign = IS_RTL ? 1 : -1
        const projected = startRef.current + (sign * g.dx) / width + (sign * g.vx) * 0.25
        goToRef.current(Math.round(projected))
      },
      onPanResponderTerminate: () => goToRef.current(indexRef.current),
    }),
  )

  const openInCalendar = (hijri: YMD) => {
    setView({ year: hijri.year, month: hijri.month })
    setSelectedDay(hijri.day)
    goTo(0)
  }

  const openInConverter = (hijri: YMD) => {
    seedNonce.current += 1
    setSeed({ direction: 'h2g', date: hijri, nonce: seedNonce.current })
    goTo(1)
  }

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (IS_RTL ? 1 : -1) * pagerWidth],
  })

  const settledHeight = heights[index]
  const pagerHeight = !moving && settledHeight > 0 ? settledHeight : undefined

  const setHeight = (page: 0 | 1) => (event: LayoutChangeEvent) => {
    const height = Math.round(event.nativeEvent.layout.height)
    setHeights((current) => {
      if (current[page] === height) return current
      const next: [number, number] = [current[0], current[1]]
      next[page] = height
      return next
    })
  }

  return (
    <AppShell>
      <View style={{ maxWidth: 736, width: '100%', alignSelf: 'center' }}>
        <View style={{ marginBottom: 20 }}>
          <Txt size="sm" color={colors.mutedForeground}>
            تقويم شهري وتحويل بين الهجري والميلادي.
          </Txt>
        </View>

        <View style={{ marginBottom: 20, gap: 4 }}>
          <Txt size="sm" color={colors.mutedForeground}>
            {formatGregorian(today.gregorian)}
          </Txt>
          <Txt size="2xl" weight="bold">
            {formatHijri(today.hijri)}
          </Txt>
        </View>

        <View style={{ marginBottom: 16 }}>
          <TabStrip progress={progress} index={index} onSelect={goTo} />
        </View>

        <View
          {...pan.panHandlers}
          onLayout={(event) => {
            const width = event.nativeEvent.layout.width
            widthRef.current = width
            setPagerWidth(width)
          }}
          style={{ overflow: 'hidden', height: pagerHeight, opacity: pagerWidth > 0 ? 1 : 0 }}
        >
          <Animated.View
            style={{
              width: pagerWidth * 2,
              flexDirection: 'row',
              alignItems: 'flex-start',
              transform: [{ translateX }],
            }}
          >
            <View style={{ width: pagerWidth, paddingHorizontal: 8 }} onLayout={setHeight(0)}>
              <CalendarTab
                today={today}
                view={view}
                setView={setView}
                selectedDay={selectedDay}
                setSelectedDay={setSelectedDay}
                onConvert={openInConverter}
              />
            </View>
            <View style={{ width: pagerWidth, paddingHorizontal: 8 }} onLayout={setHeight(1)}>
              <ConverterTab today={today} seed={seed} onOpenInCalendar={openInCalendar} />
            </View>
          </Animated.View>
        </View>

        <Txt size="xs" color={colors.mutedForeground} align="center" style={{ marginTop: 16 }}>
          {usesUmmAlQura()
            ? 'الحساب وفق تقويم أم القرى، وقد يختلف يوم الشهر بحسب رؤية الهلال.'
            : 'الحساب وفق التقويم الحسابي، وقد يختلف عن أم القرى بيوم واحد. اعتمد الرؤية الرسمية للأهلة.'}
        </Txt>
      </View>
    </AppShell>
  )
}

// ---------------------------------------------------------------------------
// Calendar tab
// ---------------------------------------------------------------------------

function NavButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  const { colors } = useAppTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.muted,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {children}
    </Pressable>
  )
}

function CalendarTab({
  today,
  view,
  setView,
  selectedDay,
  setSelectedDay,
  onConvert,
}: {
  today: TodayInfo
  view: { year: number; month: number }
  setView: (next: { year: number; month: number }) => void
  selectedDay: number
  setSelectedDay: (day: number) => void
  onConvert: (hijri: YMD) => void
}) {
  const { colors } = useAppTheme()
  const [pickerVisible, setPickerVisible] = useState(false)
  const [yearDraft, setYearDraft] = useState<string | null>(null)
  const yearInput = yearDraft ?? String(view.year)

  const openPicker = () => {
    setYearDraft(null)
    setPickerVisible(true)
  }

  const commitYear = () => {
    setYearDraft(null)
    const parsed = parseInt(toWesternDigits(yearInput), 10)
    if (!Number.isFinite(parsed) || parsed < HIJRI_YEAR_RANGE.min || parsed > HIJRI_YEAR_RANGE.max) return
    if (parsed !== view.year) setView({ year: parsed, month: view.month })
  }

  const monthName = HIJRI_MONTHS[view.month - 1]
  const isCurrentMonth = view.month === today.hijri.month && view.year === today.hijri.year

  const { startJdn, length } = useMemo(() => {
    const start = hijriToJdn({ year: view.year, month: view.month, day: 1 })
    return { startJdn: start ?? 0, length: hijriMonthLength(view.year, view.month) }
  }, [view.year, view.month])

  const weeks = useMemo(() => {
    const cells: (number | null)[] = [...Array(jdnWeekday(startJdn)).fill(null), ...Array.from({ length }, (_, i) => i + 1)]
    while (cells.length % 7 !== 0) cells.push(null)
    const rows: (number | null)[][] = []
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
    return rows
  }, [startJdn, length])

  const goPrev = () => {
    setSelectedDay(0)
    setView(view.month === 1 ? { year: view.year - 1, month: 12 } : { year: view.year, month: view.month - 1 })
  }
  const goNext = () => {
    setSelectedDay(0)
    setView(view.month === 12 ? { year: view.year + 1, month: 1 } : { year: view.year, month: view.month + 1 })
  }
  const goToday = () => {
    setView({ year: today.hijri.year, month: today.hijri.month })
    setSelectedDay(today.hijri.day)
  }

  const selectedJdn = selectedDay > 0 && selectedDay <= length ? startJdn + selectedDay - 1 : null
  const selectedHijri: YMD | null = selectedJdn ? { year: view.year, month: view.month, day: selectedDay } : null
  const selectedGregorian = selectedJdn ? jdnToGregorian(selectedJdn) : null
  const diff = selectedJdn ? selectedJdn - today.jdn : null

  const relativeLabel =
    diff === null
      ? ''
      : diff === 0
        ? 'اليوم'
        : diff === 1
          ? 'غدًا'
          : diff === -1
            ? 'أمس'
            : diff > 0
              ? `بعد ${toWesternDigits(diff)} يوم`
              : `قبل ${toWesternDigits(Math.abs(diff))} يوم`

  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          borderRadius: radius['2xl'],
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          padding: 12,
        }}
      >
        {/* Month switcher */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <NavButton onPress={goPrev} label="الشهر السابق">
            <ChevronRight size={20} color={colors.foreground} />
          </NavButton>

          <Pressable
            onPress={openPicker}
            style={{ alignItems: 'center', flexShrink: 1, paddingHorizontal: 8, paddingVertical: 6 }}
          >
            <Txt size="lg" weight="bold" align="center">
              {monthName} {toWesternDigits(view.year)}
            </Txt>
            <Txt size="xs" color={colors.mutedForeground} align="center" style={{ marginTop: 2 }}>
              {gregorianSpanOfHijriMonth(view.year, view.month)}
            </Txt>
            <Txt size="xs" color={colors.primary} weight="semibold" style={{ marginTop: 4 }}>
              اضغط للاختيار
            </Txt>
          </Pressable>

          <NavButton onPress={goNext} label="الشهر التالي">
            <ChevronLeft size={20} color={colors.foreground} />
          </NavButton>
        </View>

        {!isCurrentMonth ? (
          <Pressable onPress={goToday} style={{ alignSelf: 'center', marginTop: 8, paddingVertical: 4, paddingHorizontal: 12 }}>
            <Txt size="xs" weight="semibold" color={colors.primary}>
              العودة لشهر اليوم
            </Txt>
          </Pressable>
        ) : null}

        {/* Weekdays */}
        <View style={{ marginTop: 12, flexDirection: 'row' }}>
          {WEEK_DAYS_SHORT.map((day) => (
            <View key={day} style={{ flex: 1, alignItems: 'center' }}>
              <Txt size="xs" color={colors.mutedForeground} align="center">
                {day}
              </Txt>
            </View>
          ))}
        </View>

        {/* Days */}
        <View style={{ marginTop: 8, gap: 2 }}>
          {weeks.map((week, weekIndex) => (
            <View key={weekIndex} style={{ flexDirection: 'row' }}>
              {week.map((day, dayIndex) => {
                if (day === null) return <View key={dayIndex} style={{ flex: 1 }} />
                const isSelected = day === selectedDay
                const isToday = isCurrentMonth && day === today.hijri.day
                const gregorianDay = jdnToGregorian(startJdn + day - 1).day
                const textColor = isSelected ? colors.primaryForeground : colors.foreground
                return (
                  <Pressable
                    key={dayIndex}
                    onPress={() => setSelectedDay(day)}
                    accessibilityRole="button"
                    accessibilityLabel={`${toWesternDigits(day)} ${monthName}`}
                    style={{ flex: 1, padding: 2 }}
                  >
                    <View
                      style={{
                        aspectRatio: 1,
                        borderRadius: '25%',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isSelected ? colors.primary : isToday ? colors.muted : 'transparent',
                        borderWidth: isToday && !isSelected ? 1 : 0,
                        borderColor: colors.primary,
                      }}
                    >
                      <Txt size="sm" weight={isSelected || isToday ? 'bold' : 'medium'} color={textColor} align="center">
                        {toWesternDigits(day)}
                      </Txt>
                      <Txt
                        size="xs"
                        color={isSelected ? colors.primaryForeground : colors.mutedForeground}
                        align="center"
                        style={{ fontSize: 9, lineHeight: 11, opacity: isSelected ? 0.8 : 1 }}
                      >
                        {toWesternDigits(gregorianDay)}
                      </Txt>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          ))}
        </View>
      </View>

      {/* Selected day */}
      {selectedHijri && selectedGregorian && selectedJdn ? (
        <View
          style={{
            borderRadius: radius['2xl'],
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
            padding: 16,
            gap: 4,
          }}
        >
          <Txt size="xs" color={colors.mutedForeground}>
            {WEEK_DAYS[jdnWeekday(selectedJdn)]} · {relativeLabel}
          </Txt>
          <Txt size="lg" weight="bold">
            {formatHijri(selectedHijri)}
          </Txt>
          <Txt size="sm" color={colors.mutedForeground}>
            {formatGregorian(selectedGregorian)}
          </Txt>
        </View>
      ) : (
        <View style={{ padding: 16 }}>
          <Txt size="sm" color={colors.mutedForeground} align="center">
            اختر يومًا لعرض تاريخه
          </Txt>
        </View>
      )}

      <Modal visible={pickerVisible} transparent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
        <Pressable
          onPress={() => setPickerVisible(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }}
        >
          <Pressable
            onPress={() => undefined}
            style={{
              borderRadius: radius['2xl'],
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              padding: 16,
              maxHeight: '85%',
              direction: 'rtl',
            }}
          >
            <Txt size="lg" weight="bold" style={{ marginBottom: 12 }}>
              اختر الشهر والسنة
            </Txt>

            <MonthSelect
              label="الشهر"
              names={HIJRI_MONTHS}
              value={view.month}
              onChange={(month) => setView({ year: view.year, month })}
            />

            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 16 }} />

            <View>
              <Txt size="xs" color={colors.mutedForeground} style={{ marginBottom: 8 }}>
                السنة الهجرية
              </Txt>
              <TextInput
                value={yearInput}
                onChangeText={(text) => setYearDraft(toWesternDigits(text).replace(/\D/g, ''))}
                onBlur={commitYear}
                onSubmitEditing={commitYear}
                keyboardType="number-pad"
                returnKeyType="done"
                maxLength={4}
                placeholder={toWesternDigits(view.year)}
                placeholderTextColor={colors.mutedForeground}
                textAlign="center"
                accessibilityLabel="السنة الهجرية"
                style={{
                  height: 48,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.muted,
                  color: colors.foreground,
                  fontSize: 18,
                  fontWeight: '600',
                }}
              />
              <Txt size="xs" color={colors.mutedForeground} align="center" style={{ marginTop: 6 }}>
                {`من ${toWesternDigits(HIJRI_YEAR_RANGE.min)} إلى ${toWesternDigits(HIJRI_YEAR_RANGE.max)}`}
              </Txt>
            </View>

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <Button variant="outline" style={{ flex: 1 }} onPress={goToday}>
                <Txt size="sm" weight="semibold">
                  شهر اليوم
                </Txt>
              </Button>
              <Button style={{ flex: 1 }} onPress={() => setPickerVisible(false)}>
                <Txt size="sm" weight="semibold" color={colors.primaryForeground}>
                  تم
                </Txt>
              </Button>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

// ---------------------------------------------------------------------------
// Converter tab
// ---------------------------------------------------------------------------

function ConverterTab({
  today,
  seed,
  onOpenInCalendar,
}: {
  today: TodayInfo
  seed: { direction: Direction; date: YMD; nonce: number } | null
  onOpenInCalendar: (hijri: YMD) => void
}) {
  const { colors } = useAppTheme()

  const [direction, setDirection] = useState<Direction>(seed?.direction ?? 'g2h')
  const [dayText, setDayText] = useState(String((seed?.date ?? today.gregorian).day))
  const [month, setMonth] = useState((seed?.date ?? today.gregorian).month)
  const [yearText, setYearText] = useState(String((seed?.date ?? today.gregorian).year))

  const range = direction === 'g2h' ? GREGORIAN_YEAR_RANGE : HIJRI_YEAR_RANGE
  const monthNames = direction === 'g2h' ? GREGORIAN_MONTHS : HIJRI_MONTHS

  const result = useMemo<ConverterResult>(() => {
    const day = parseInt(dayText, 10)
    const year = parseInt(yearText, 10)
    if (!day || !year) return { error: 'أدخل اليوم والسنة لعرض النتيجة' as const }
    if (year < range.min || year > range.max) {
      return { error: `السنة يجب أن تكون بين ${toWesternDigits(range.min)} و${toWesternDigits(range.max)}` as const }
    }
    const input: YMD = { year, month, day }

    if (direction === 'g2h') {
      if (!isValidGregorian(input)) return { error: 'هذا التاريخ الميلادي غير صحيح' as const }
      const jdn = gregorianToJdn(input)
      const hijri = gregorianToHijri(input)
      return { main: formatHijri(hijri), weekday: WEEK_DAYS[jdnWeekday(jdn)], jdn, hijri, gregorian: input }
    }

    if (!isValidHijri(input)) {
      return { error: 'هذا التاريخ الهجري غير صحيح، فقد يكون الشهر 29 يومًا فقط' as const }
    }
    const jdn = hijriToJdn(input) as number
    const gregorian = jdnToGregorian(jdn)
    return { main: formatGregorian(gregorian), weekday: WEEK_DAYS[jdnWeekday(jdn)], jdn, hijri: input, gregorian }
  }, [dayText, yearText, month, direction, range.min, range.max])

  const switchDirection = (next: Direction) => {
    if (next === direction) return
    // Carry the current result over so the user can convert back.
    if ('hijri' in result) {
      const carried = next === 'h2g' ? result.hijri : result.gregorian
      setDayText(String(carried.day))
      setMonth(carried.month)
      setYearText(String(carried.year))
    } else {
      const fallback = next === 'h2g' ? today.hijri : today.gregorian
      setDayText(String(fallback.day))
      setMonth(fallback.month)
      setYearText(String(fallback.year))
    }
    setDirection(next)
  }

  const useToday = () => {
    const source = direction === 'g2h' ? today.gregorian : today.hijri
    setDayText(String(source.day))
    setMonth(source.month)
    setYearText(String(source.year))
  }

  // Apply a new seed coming from the calendar tab.
  const [appliedSeed, setAppliedSeed] = useState(seed?.nonce)
  if (seed && seed.nonce !== appliedSeed) {
    setAppliedSeed(seed.nonce)
    setDirection(seed.direction)
    setDayText(String(seed.date.day))
    setMonth(seed.date.month)
    setYearText(String(seed.date.year))
  }

  return (
    <View style={{ gap: 16 }}>
      <View
        style={{
          borderRadius: radius['2xl'],
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          padding: 16,
          gap: 16,
        }}
      >
        <Segmented<Direction>
          value={direction}
          onChange={switchDirection}
          options={[
            { key: 'g2h', label: 'ميلادي ← هجري' },
            { key: 'h2g', label: 'هجري ← ميلادي' },
          ]}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt size="sm" weight="semibold">
            {direction === 'g2h' ? 'التاريخ الميلادي' : 'التاريخ الهجري'}
          </Txt>
          <Pressable onPress={useToday} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <CalendarSearch size={14} color={colors.mutedForeground} />
            <Txt size="xs" color={colors.mutedForeground}>
              تاريخ اليوم
            </Txt>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field label="اليوم" value={dayText} onChangeText={setDayText} placeholder="1" maxLength={2} />
          <Field label="السنة" value={yearText} onChangeText={setYearText} placeholder="2026" maxLength={4} />
        </View>

        <MonthSelect label="الشهر" names={monthNames} value={month} onChange={setMonth} />
      </View>

      {/* Result */}
      <View
        style={{
          borderRadius: radius['2xl'],
          borderWidth: 1,
          borderColor: 'main' in result ? colors.primary : colors.border,
          backgroundColor: 'main' in result ? colors.primary : colors.card,
          padding: 20,
          gap: 6,
        }}
      >
        {'main' in result ? (
          <>
            <Txt size="xs" color={colors.primaryForeground} style={{ opacity: 0.75 }}>
              {direction === 'g2h' ? 'يوافق بالتاريخ الهجري' : 'يوافق بالتاريخ الميلادي'} · {result.weekday}
            </Txt>
            <Txt size="xl" weight="bold" color={colors.primaryForeground}>
              {result.main}
            </Txt>
            {result.jdn - today.jdn !== 0 ? (
              <Txt size="sm" color={colors.primaryForeground} style={{ opacity: 0.85 }}>
                {result.jdn > today.jdn
                  ? `بعد ${toWesternDigits(result.jdn - today.jdn)} يوم من اليوم`
                  : `قبل ${toWesternDigits(today.jdn - result.jdn)} يوم من اليوم`}
              </Txt>
            ) : (
              <Txt size="sm" color={colors.primaryForeground} style={{ opacity: 0.85 }}>
                هذا هو تاريخ اليوم
              </Txt>
            )}
          </>
        ) : (
          <>
            <Txt size="xs" color={colors.mutedForeground}>
              النتيجة
            </Txt>
            <Txt size="sm" color={colors.mutedForeground}>
              {result.error}
            </Txt>
          </>
        )}
      </View>

      {'hijri' in result ? (
        <Button
          variant="outline"
          style={{ height: 44, borderColor: colors.border, backgroundColor: colors.muted, gap: 8 }}
          onPress={() => onOpenInCalendar(result.hijri)}
        >
          <CalendarDays size={16} color={colors.foreground} />
          <Txt size="sm" weight="medium">
            اعرض هذا اليوم في التقويم
          </Txt>
        </Button>
      ) : null}
    </View>
  )
}
