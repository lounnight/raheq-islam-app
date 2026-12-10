import { useRouter } from 'expo-router'
import { AlertCircle, BookOpen, Dices, RefreshCw, Search } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native'

import { AppShell } from '../src/app-shell'
import { HadithCard } from '../src/hadith/HadithCard'
import { useDebouncedValue, useHadithCollections, useHadithSearch, useRandomHadith } from '../src/hadith/hooks'
import type { Hadith } from '../src/hadith/api'
import { radius, useAppTheme } from '../src/theme'
import { Badge, Button, Txt } from '../src/ui'

export default function HadithScreen() {
  const { colors } = useAppTheme()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedQuery = useDebouncedValue(searchQuery, 400)

  const random = useRandomHadith()
  const collections = useHadithCollections()
  const search = useHadithSearch(debouncedQuery)

  const openHadith = (hadith: Hadith) => {
    if (!hadith.collection || hadith.collection === 'curated' || !hadith.number) return
    router.push({
      pathname: '/hadith/detail',
      params: { book: hadith.collection, number: hadith.number },
    } as never)
  }

  const openBook = (key: string, name: string) => {
    router.push({ pathname: '/hadith/[book]', params: { book: key, name } } as never)
  }

  return (
    <AppShell>
      <View style={{ gap: 32 }}>
        <Txt size="base" color={colors.mutedForeground}>
          تصفح الأحاديث النبوية من كتب السنة، وابحث فيها، واقرأ الترجمات.
        </Txt>

        {collections.error || random.error ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              padding: 12,
            }}
          >
            <AlertCircle size={16} color={colors.destructive} />
            <Txt size="xs" color={colors.mutedForeground} style={{ flex: 1 }}>
              {collections.error ?? random.error}
              {' · '}يتم عرض المحتوى المحفوظ حتى عودة الاتصال.
            </Txt>
          </View>
        ) : null}

        {/* Random hadith */}
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size="lg" weight="semibold">
              حديث عشوائي
            </Txt>
            <Button
              variant="outline"
              disabled={random.loading}
              onPress={() => void random.refresh()}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {random.loading ? (
                  <ActivityIndicator size="small" color={colors.foreground} />
                ) : (
                  <Dices size={16} color={colors.foreground} />
                )}
                <Txt size="sm" weight="medium" color={colors.foreground}>
                  حديث آخر
                </Txt>
              </View>
            </Button>
          </View>
          <HadithCard hadith={random.hadith} onOpen={() => openHadith(random.hadith)} />
        </View>

        {/* Search */}
        <View style={{ gap: 12 }}>
          <View style={{ width: '100%', maxWidth: 576 }}>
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
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="ابحث في الأحاديث..."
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

          {searchQuery.trim() ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {search.loading ? <ActivityIndicator size="small" color={colors.primary} /> : null}
                <Txt size="sm" color={colors.mutedForeground}>
                  {search.loading
                    ? 'جارٍ البحث...'
                    : search.results
                      ? `${search.results.length} نتيجة`
                      : ''}
                </Txt>
              </View>
              {search.source ? (
                <Txt size="xs" color={colors.mutedForeground}>
                  {search.source === 'local'
                    ? 'بحث محلي في الأحاديث المختارة. استخدم كلمة إنجليزية للبحث في كل المكتبة.'
                    : 'البحث متاح حاليًا في الترجمات الإنجليزية عبر مصدر الأحاديث.'}
                </Txt>
              ) : null}
              {search.error ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    padding: 16,
                  }}
                >
                  <Txt size="sm" color={colors.destructive} align="center">
                    تعذّر البحث الآن. حاول مرة أخرى لاحقًا.
                  </Txt>
                </View>
              ) : null}
              {!search.loading && search.results && search.results.length === 0 && !search.error ? (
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
                    لا توجد نتائج مطابقة. جرّب كلمات مختلفة.
                  </Txt>
                </View>
              ) : null}
              {search.results?.map((hadith) => (
                <HadithCard key={hadith.id} hadith={hadith} onOpen={() => openHadith(hadith)} compact />
              ))}
            </View>
          ) : null}
        </View>

        {/* Books */}
        <View>
          <View style={{ marginBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size="lg" weight="semibold">
              كتب الحديث
            </Txt>
            <Pressable
              onPress={collections.refresh}
              accessibilityLabel="تحديث كتب الحديث"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}
            >
              {collections.loading ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <RefreshCw size={14} color={colors.primary} />
              )}
              <Txt size="xs" color={colors.primary}>
                تحديث
              </Txt>
            </Pressable>
          </View>
          <View style={{ gap: 10 }}>
            {collections.collections.map((book) => (
              <Pressable
                key={book.key}
                onPress={() => openBook(book.key, book.arabicName || book.name)}
                accessibilityRole="button"
                accessibilityLabel={book.arabicName || book.name}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 14,
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.muted : colors.card,
                  padding: 14,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.lg,
                    backgroundColor: colors.muted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <BookOpen size={20} color={colors.mutedForeground} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt size="base" weight="bold" numberOfLines={1}>
                    {book.arabicName || book.name}
                  </Txt>
                  <Txt size="xs" color={colors.mutedForeground} numberOfLines={1}>
                    {book.author || book.reliability}
                  </Txt>
                </View>
                <Badge variant="secondary">{book.totalHadiths.toLocaleString('ar-EG-u-nu-latn')} حديث</Badge>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </AppShell>
  )
}
