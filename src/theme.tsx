import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'

/**
 * Raheq design tokens — 1:1 port of raheq-islam-website/app/globals.css.
 *
 * The website uses the shadcn "neutral" OKLCH palette. The values below are the
 * sRGB equivalents of the neutral OKLCH tokens in app/globals.css.
 *
 * Light:  background #ffffff · foreground #0a0a0a · card #ffffff · primary #171717
 *         primary-fg #fafafa · secondary/muted/accent #f5f5f5 · muted-fg #737373
 *         destructive #e7000b · border/input #e5e5e5 · ring #a1a1a1 · radius .625rem (10px)
 * Dark:   background #0a0a0a · foreground #fafafa · card/popover #171717
 *         primary #e5e5e5 · primary-fg #171717 · secondary/muted/accent #262626
 *         muted-fg #a1a1a1 · destructive #ff6467 · border rgba(255,255,255,.1)
 *         input rgba(255,255,255,.15) · ring #737373
 */

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const colors = {
  light: {
    background: '#ffffff',
    foreground: '#0a0a0a',
    card: '#ffffff',
    cardForeground: '#0a0a0a',
    popover: '#ffffff',
    popoverForeground: '#0a0a0a',
    primary: '#171717',
    primaryForeground: '#fafafa',
    secondary: '#f5f5f5',
    secondaryForeground: '#171717',
    muted: '#f5f5f5',
    mutedForeground: '#737373',
    accent: '#f5f5f5',
    accentForeground: '#171717',
    destructive: '#e7000b',
    border: '#e5e5e5',
    input: '#e5e5e5',
    ring: '#a1a1a1',
    sidebar: '#fafafa',
    sidebarForeground: '#0a0a0a',
    sidebarPrimary: '#171717',
    sidebarPrimaryForeground: '#fafafa',
    sidebarAccent: '#f5f5f5',
    sidebarAccentForeground: '#171717',
    sidebarBorder: '#e5e5e5',
    sidebarRing: '#a1a1a1',
  },
  dark: {
    background: '#0a0a0a',
    foreground: '#fafafa',
    card: '#171717',
    cardForeground: '#fafafa',
    popover: '#171717',
    popoverForeground: '#fafafa',
    primary: '#e5e5e5',
    primaryForeground: '#171717',
    secondary: '#262626',
    secondaryForeground: '#fafafa',
    muted: '#262626',
    mutedForeground: '#a1a1a1',
    accent: '#262626',
    accentForeground: '#fafafa',
    destructive: '#ff6467',
    border: 'rgba(255,255,255,0.10)',
    input: 'rgba(255,255,255,0.15)',
    ring: '#737373',
    sidebar: '#171717',
    sidebarForeground: '#fafafa',
    sidebarPrimary: '#1447e6',
    sidebarPrimaryForeground: '#fafafa',
    sidebarAccent: '#262626',
    sidebarAccentForeground: '#fafafa',
    sidebarBorder: 'rgba(255,255,255,0.10)',
    sidebarRing: '#a1a1a1',
  },
} as const

export type Palette = { [K in keyof typeof colors.light]: string }

/** Semantic colors used for persistent Quran verse markers and recitation. */
export const quranMarkColors = {
  bookmark: { light: '#2563EB', dark: '#60A5FA' },
  note: { light: '#B8860B', dark: '#FBBF24' },
  // Distinct from manual selection (neutral primary) and from bookmark/note
  // text colors, so the currently recited ayah is never ambiguous.
  reciting: { light: '#0F766E', dark: '#2DD4BF' },
} as const

/** Tailwind v4 radius scale derived from `--radius: 0.625rem` (10px). */
export const radius = {
  sm: 6,
  md: 8,
  lg: 10,
  xl: 14,
  '2xl': 18,
  '3xl': 22,
  '4xl': 26,
  full: 9999,
} as const

/** Tailwind spacing scale: 1 = 4px. */
export const space = (n: number) => n * 4

/** Apply the alpha utilities used in the website's Tailwind classes. */
export function colorWithAlpha(value: string, opacity: number): string {
  const hex = value.match(/^#([\da-f]{6})$/i)
  if (hex) {
    const channels = hex[1].match(/[\da-f]{2}/gi)!.map((channel) => Number.parseInt(channel, 16))
    return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`
  }
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/i)
  if (rgba) return `rgba(${rgba[1]}, ${rgba[2]}, ${rgba[3]}, ${Number(rgba[4]) * opacity})`
  return value
}

/** Tailwind default font sizes / line heights (px). */
export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
} as const

export const lineHeight = {
  xs: 16,
  sm: 20,
  base: 24,
  lg: 28,
  xl: 28,
  '2xl': 32,
  '3xl': 36,
  '4xl': 40,
  '5xl': 48,
} as const

/** Named line-heights used across the site. */
export const leading = {
  none: 1,
  tight: 1.25,
  snug: 1.375,
  normal: 1.5,
  relaxed: 1.625,
  loose: 2,
} as const

/**
 * The website font stack is `Cairo, sans-serif` (--font-arabic) with
 * `Amiri Quran` for the `quran-name` / names of Allah.
 */
export const font = {
  regular: 'Cairo_400Regular',
  medium: 'Cairo_500Medium',
  semibold: 'Cairo_600SemiBold',
  bold: 'Cairo_700Bold',
  extrabold: 'Cairo_800ExtraBold',
  black: 'Cairo_900Black',
  amiri: 'AmiriQuran_400Regular',
} as const

export type FontWeight = keyof typeof font

export function weightToFont(weight?: string | number): string {
  switch (weight) {
    case '500':
    case 500:
      return font.medium
    case '600':
    case 600:
      return font.semibold
    case '700':
    case 700:
      return font.bold
    case '800':
    case 800:
      return font.extrabold
    case '900':
    case 900:
      return font.black
    default:
      return font.regular
  }
}

export type ThemeContextValue = {
  theme: ResolvedTheme
  themeMode: ThemeMode
  toggleTheme: () => void
  setTheme: (theme: ResolvedTheme) => void
  setThemeMode: (mode: ThemeMode) => void
  colors: Palette
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system: ResolvedTheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system')

  const theme: ResolvedTheme = themeMode === 'system' ? system : themeMode

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeMode,
      toggleTheme: () =>
        setThemeModeState((current) => (current === 'dark' ? 'light' : 'dark')),
      setTheme: (next: ResolvedTheme) => setThemeModeState(next),
      setThemeMode: (mode: ThemeMode) => setThemeModeState(mode),
      colors: colors[theme],
    }),
    [theme, themeMode],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useAppTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useAppTheme must be used within ThemeProvider')
  }
  return context
}

export function useThemeColors(): Palette {
  return useAppTheme().colors
}
