import { Heart, Search, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { AppShell } from '../src/app-shell'
import { colorWithAlpha, font, radius, useAppTheme } from '../src/theme'
import { Badge, Button, Card, Txt } from '../src/ui'

type NameItem = { id: number; name: string; text: string }
const FAVORITES_KEY = 'raheq_allah_names_favorites'

export default function AllahNamesScreen() {
  const { colors } = useAppTheme()
  const [searchQuery, setSearchQuery] = useState('')
  const [selected, setSelected] = useState<NameItem | null>(null)
  const [items, setItems] = useState<NameItem[]>([])
  const [favorites, setFavorites] = useState<number[]>([])
  const [favoritesOnly, setFavoritesOnly] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(FAVORITES_KEY)
      .then((raw) => {
        if (!raw) return
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setFavorites([...new Set(parsed.filter((id): id is number => Number.isSafeInteger(id) && id > 0))])
        }
      })
      .catch(() => {})

    let active = true

    fetch('https://cdn.jsdelivr.net/gh/lounnight/raheq-data@main/database/allahnames/allahnames.json')
      .then((response) => response.json())
      .then((data: { id?: number; name?: string; text?: string }[]) => {
        if (!active) return

        const mapped = data.map((item, index) => ({
          id: Number(item.id ?? index + 1),
          name: String(item.name ?? ''),
          text: String(item.text ?? ''),
        }))

        setItems(mapped)
      })
      .catch(() => {
        if (active) setItems([])
      })

    return () => {
      active = false
    }
  }, [])

  const query = searchQuery.trim()
  const filtered = items.filter((item) => {
    if (favoritesOnly && !favorites.includes(item.id)) return false
    if (!query) return true
    return (
      item.name.includes(query) ||
      item.text.includes(query) ||
      String(item.id).includes(query)
    )
  })

  const toggleFavorite = (id: number) => {
    const next = favorites.includes(id) ? favorites.filter((favorite) => favorite !== id) : [...favorites, id]
    setFavorites(next)
    void AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next)).catch(() => {})
  }

  return (
    <AppShell>
      <View style={{ gap: 32 }}>
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <View style={{ flexShrink: 1 }}>
            <Txt size="base" color={colors.mutedForeground} lh={26}>
              تصفح الأسماء وشروحها، واحفظ ما ترغب بالعودة إليه في المفضلة.
            </Txt>
          </View>
          <Badge variant="secondary">{items.length} اسمًا</Badge>
        </View>

        {/* Search */}
        <View
          style={{
            gap: 16,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
            padding: 16,
          }}
        >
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
              <Search size={20} color={colors.mutedForeground} />
            </View>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="ابحث بالاسم أو الشرح أو الرقم..."
              placeholderTextColor={colors.mutedForeground}
              style={{
                width: '100%',
                height: 44,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.input,
                backgroundColor: colors.background === '#0a0a0a' ? colorWithAlpha(colors.input, 0.3) : 'transparent',
                paddingRight: 44,
                paddingLeft: 10,
                fontSize: 14,
                fontFamily: font.regular,
                writingDirection: 'rtl',
                textAlign: 'right',
                color: colors.foreground,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button
              onPress={() => setFavoritesOnly(false)}
              variant={favoritesOnly ? 'outline' : 'default'}
              size="lg"
              style={{ height: 44 }}
              title="كل الأسماء"
            />
            <Button
              onPress={() => setFavoritesOnly(true)}
              variant={favoritesOnly ? 'default' : 'outline'}
              size="lg"
              style={{ height: 44 }}
            >
              <Heart size={16} color={favoritesOnly ? colors.primaryForeground : colors.foreground} />
              <Txt size="sm" weight="medium" color={favoritesOnly ? colors.primaryForeground : colors.foreground}>
                المفضلة ({favorites.length})
              </Txt>
            </Button>
          </View>
        </View>

        <Txt size="sm" color={colors.mutedForeground}>
          عدد النتائج: {filtered.length}
        </Txt>

        {filtered.length ? (
          <View style={{ gap: 16 }}>
            {filtered.map((item) => (
              <Card key={item.id}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Badge variant="secondary">رقم {item.id}</Badge>
                  <Pressable
                    onPress={() => toggleFavorite(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={favorites.includes(item.id) ? `إزالة ${item.name} من المفضلة` : `إضافة ${item.name} إلى المفضلة`}
                    hitSlop={8}
                  >
                    <Heart size={20} color={favorites.includes(item.id) ? colors.primary : colors.mutedForeground} fill={favorites.includes(item.id) ? colors.primary : 'transparent'} />
                  </Pressable>
                </View>
                <Pressable onPress={() => setSelected(item)} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8, paddingBottom: 12 }}>
                  <Txt
                    family="amiri"
                    color={colors.primary}
                    align="center"
                    style={{
                      width: '100%',
                      paddingVertical: 24,
                      fontSize: 36,
                    }}
                    lh={72}
                  >
                    {item.name}
                  </Txt>
                  <Txt
                    size="sm"
                    color={colors.mutedForeground}
                    lh={28}
                    align="center"
                    numberOfLines={3}
                    style={{ marginBottom: 16 }}
                  >
                    {item.text}
                  </Txt>
                  <Txt size="xs" weight="medium" align="center">
                    عرض الشرح
                  </Txt>
                </Pressable>
              </Card>
            ))}
          </View>
        ) : (
          <View
            style={{
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              padding: 40,
              alignItems: 'center',
            }}
          >
            <Txt size="base" color={colors.mutedForeground} align="center">
              لا توجد أسماء مطابقة للبحث.
            </Txt>
            <Button
              variant="outline"
              style={{ height: 44, marginTop: 16 }}
              title="عرض كل الأسماء"
              onPress={() => setSearchQuery('')}
            />
          </View>
        )}

        {/* Details */}
        <Modal
          visible={Boolean(selected)}
          animationType="fade"
          transparent
          onRequestClose={() => setSelected(null)}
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
                maxWidth: 576,
                maxHeight: '85%',
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                padding: 24,
                direction: 'rtl',
              }}
            >
              {selected ? (
                <ScrollView>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Txt size="sm" color={colors.mutedForeground}>
                      رقم الاسم: {selected.id}
                    </Txt>
                    <Button
                      variant="ghost"
                      size="icon"
                      onPress={() => setSelected(null)}
                      accessibilityLabel="إغلاق"
                    >
                      <X size={16} color={colors.foreground} />
                    </Button>
                  </View>

                  <Txt
                    family="amiri"
                    color={colors.primary}
                    align="center"
                    style={{ paddingVertical: 20, fontSize: 48, lineHeight: 96 }}
                  >
                    {selected.name}
                  </Txt>

                  <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20 }}>
                    <Txt size="sm" weight="semibold" style={{ marginBottom: 12, width: '100%', textAlign: 'right' }}>
                      الشرح
                    </Txt>
                    <Txt size="base" lh={32} style={{ marginBottom: 25, width: '100%', textAlign: 'right' }}>
                      {selected.text}
                    </Txt>
                  </View>
                </ScrollView>
              ) : null}
            </View>
          </View>
        </Modal>
      </View>
    </AppShell>
  )
}
