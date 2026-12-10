import { useLocalSearchParams } from 'expo-router'
import { AlertCircle, RefreshCw, Search } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AppShell } from '../../src/app-shell'
import { filterHadithsLocally, isKnownCollectionKey } from '../../src/hadith/api'
import { HadithCard } from '../../src/hadith/HadithCard'
import { useHadithFeed } from '../../src/hadith/hooks'
import { radius, useAppTheme } from '../../src/theme'
import { Button, Txt } from '../../src/ui'

export default function HadithBookScreen() {
  const { colors } = useAppTheme()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ book?: string; name?: string }>()
  const book = typeof params.book === 'string' ? params.book : ''
  const bookName = typeof params.name === 'string' && params.name ? params.name : book
  const [filter, setFilter] = useState('')
  const feed = useHadithFeed(book)
  const visible = useMemo(() => filterHadithsLocally(feed.items, filter), [feed.items, filter])

  return (
    <AppShell title={bookName || 'كتب الحديث'} scrollable={false}>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
        <View style={{ gap: 12, marginBottom: 12 }}>
          <Txt size="sm" color={colors.mutedForeground}>
            {isKnownCollectionKey(book)
              ? 'اختر حديثًا لقراءته، واستخدم البحث للتصفية داخل الصفحات المحمّلة.'
              : 'هذه المجموعة غير متاحة في المصدر.'}
          </Txt>
          <View style={{ width: '100%' }}>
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
              value={filter}
              onChangeText={setFilter}
              placeholder="ابحث داخل الكتاب..."
              placeholderTextColor={colors.mutedForeground}
              style={{
                width: '100%',
                height: 40,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.input,
                backgroundColor: colors.background === '#0a0a0a' ? 'rgba(255,255,255,0.045)' : 'transparent',
                paddingRight: 40,
                paddingLeft: 10,
                fontSize: 14,
                fontFamily: 'Cairo_400Regular',
                writingDirection: 'rtl',
                textAlign: 'right',
                color: colors.foreground,
              }}
            />
          </View>
          {filter ? (
            <Txt size="xs" color={colors.mutedForeground}>
              {visible.length} نتيجة من {feed.items.length} حديث محمّل
            </Txt>
          ) : null}
        </View>

        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <HadithCard hadith={item} compact />}
          contentContainerStyle={{ gap: 12, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          refreshing={feed.loading && feed.items.length === 0}
          onRefresh={feed.refresh}
          onEndReached={() => {
            if (!filter) feed.loadMore()
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            feed.error && feed.items.length === 0 ? (
              <View
                style={{
                  marginBottom: 12,
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                  padding: 24,
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <AlertCircle size={22} color={colors.destructive} />
                <Txt size="sm" color={colors.mutedForeground} align="center">
                  {feed.error}
                </Txt>
                <Button variant="outline" size="sm" title="إعادة المحاولة" onPress={feed.refresh} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            !feed.loading && !feed.error ? (
              <View
                style={{
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                  padding: 32,
                }}
              >
                <Txt size="sm" color={colors.mutedForeground} align="center">
                  {filter ? 'لا توجد نتائج مطابقة في الصفحات المحمّلة.' : 'لا توجد أحاديث لعرضها.'}
                </Txt>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            <View style={{ paddingVertical: 16, alignItems: 'center' }}>
              {feed.loading && feed.items.length > 0 ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : feed.error && feed.items.length > 0 ? (
                <Pressable
                  onPress={feed.refresh}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                >
                  <RefreshCw size={14} color={colors.primary} />
                  <Txt size="xs" color={colors.primary}>
                    تعذّر تحميل المزيد · إعادة المحاولة
                  </Txt>
                </Pressable>
              ) : feed.hasMore && feed.items.length > 0 && !filter ? (
                <Button variant="outline" size="sm" title="تحميل المزيد" onPress={feed.loadMore} />
              ) : feed.items.length > 0 ? (
                <Txt size="xs" color={colors.mutedForeground} align="center">
                  نهاية المجموعة
                </Txt>
              ) : null}
            </View>
          }
        />
      </View>
    </AppShell>
  )
}
