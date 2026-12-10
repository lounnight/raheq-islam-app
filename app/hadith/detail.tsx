import { useLocalSearchParams, useRouter } from 'expo-router'
import { AlertCircle, ArrowLeft } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { AppShell } from '../../src/app-shell'
import { collectionArabicName, getHadith, type Hadith } from '../../src/hadith/api'
import { HadithCard } from '../../src/hadith/HadithCard'
import { radius, useAppTheme } from '../../src/theme'
import { Button, Txt } from '../../src/ui'

type DetailState = {
  key: string
  hadith: Hadith | null
  loading: boolean
  error: string | null
}

export default function HadithDetailScreen() {
  const { colors } = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ book?: string; number?: string }>()
  const book = typeof params.book === 'string' ? params.book : ''
  const number = typeof params.number === 'string' ? params.number : ''
  const key = `${book}:${number}`
  const missing = !book || !number
  const initialState: DetailState = {
    key,
    hadith: null,
    loading: !missing,
    error: null,
  }
  const [state, setState] = useState<DetailState>(initialState)
  const [reloadKey, setReloadKey] = useState(0)
  const current = state.key === key ? state : initialState

  useEffect(() => {
    if (!book || !number) return
    let active = true
    getHadith(book, number)
      .then((result) => {
        if (!active) return
        if (result.arabic) setState({ key: `${book}:${number}`, hadith: result, loading: false, error: null })
        else setState({ key: `${book}:${number}`, hadith: null, loading: false, error: 'لم يتم العثور على نص هذا الحديث.' })
      })
      .catch((cause: unknown) => {
        if (active) {
          setState({
            key: `${book}:${number}`,
            hadith: null,
            loading: false,
            error: cause instanceof Error ? cause.message : 'تعذّر تحميل الحديث',
          })
        }
      })
      .finally(() => {
        if (active) setState((previous) => ({ ...previous, loading: false }))
      })
    return () => {
      active = false
    }
  }, [book, number, reloadKey])

  const retry = useCallback(() => {
    setState((previous) => ({ ...previous, loading: true, error: null }))
    setReloadKey((value) => value + 1)
  }, [])
  const loading = missing ? false : current.loading
  const error = missing ? 'لم يتم تحديد الحديث المطلوب.' : current.error
  const hadith = current.hadith

  return (
    <AppShell title="تفاصيل الحديث">
      <View style={{ gap: 20 }}>
        {loading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Txt size="sm" color={colors.mutedForeground} style={{ marginTop: 12 }}>
              جارٍ تحميل الحديث...
            </Txt>
          </View>
        ) : null}

        {!loading && error ? (
          <View
            style={{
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
              {error}
            </Txt>
            <Button variant="outline" size="sm" title="إعادة المحاولة" onPress={retry} />
          </View>
        ) : null}

        {!loading && hadith ? <HadithCard hadith={hadith} /> : null}

        <Button
          variant="ghost"
          onPress={() => router.back()}
          style={{ alignSelf: 'flex-start' }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <ArrowLeft size={16} color={colors.foreground} />
            <Txt size="sm" weight="medium" color={colors.foreground}>
              رجوع
            </Txt>
          </View>
        </Button>
      </View>
    </AppShell>
  )
}
