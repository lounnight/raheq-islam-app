import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran'
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold,
  Cairo_900Black,
  useFonts,
} from '@expo-google-fonts/cairo'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { AppState, I18nManager } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { ThemeProvider, useAppTheme } from '../src/theme'
import { PrayerProvider } from '../src/prayer-context'
import { initializeAudio, syncPlaybackAfterForeground } from '../src/quran/audio'
import { initializeQuranStore } from '../src/quran/storage'
import { initializeTafsirDownloads } from '../src/quran/tafsir'

I18nManager.allowRTL(true)
I18nManager.forceRTL(true)

function ThemedStack() {
  const { theme } = useAppTheme()

  return (
    <>
      <StatusBar animated style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
    </>
  )
}

export default function RootLayout() {
  useEffect(() => {
    void Promise.allSettled([
      initializeQuranStore(),
      initializeTafsirDownloads(),
      initializeAudio(),
    ])
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncPlaybackAfterForeground()
    })
    return () => subscription.remove()
  }, [])

  useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_800ExtraBold,
    Cairo_900Black,
    AmiriQuran_400Regular,
  })

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PrayerProvider><ThemedStack /></PrayerProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
