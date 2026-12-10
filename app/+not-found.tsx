import { Link, Stack } from 'expo-router'
import { View } from 'react-native'

import { useAppTheme } from '../src/theme'
import { Txt } from '../src/ui'

export default function NotFoundScreen() {
  const { colors } = useAppTheme()
  return (
    <>
      <Stack.Screen options={{ title: 'غير موجود' }} />
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 24,
          backgroundColor: colors.background,
        }}
      >
        <Txt size="2xl" weight="bold" align="center">
          الصفحة غير موجودة
        </Txt>
        <Link href="/">
          <Txt size="base" color={colors.primary} align="center">
            العودة إلى الصفحة الرئيسية
          </Txt>
        </Link>
      </View>
    </>
  )
}
