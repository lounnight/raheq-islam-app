import { type ReactNode } from 'react'
import {
  Pressable,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'

import { useAppTheme, font, fontSize, lineHeight, radius } from './theme'

/**
 * Faithful React Native ports of the website's shadcn/ui primitives.
 * Every numeric value mirrors the Tailwind classes used on the website.
 */

// With `I18nManager.forceRTL(true)` React Native already mirrors `row`, so we
// keep the *logical* direction here (matching the website's `flex-direction: row`).
const RTL = { flexDirection: 'row' as const }

/* -------------------------------------------------------------------------- */
/* Text                                                                        */
/* -------------------------------------------------------------------------- */

type TxtProps = TextProps & {
  size?: keyof typeof fontSize
  weight?: keyof typeof font
  color?: string
  align?: 'left' | 'right' | 'center' | 'justify'
  lh?: keyof typeof lineHeight | number
  family?: keyof typeof font
  style?: StyleProp<TextStyle>
}

export function Txt({
  size = 'base',
  weight = 'regular',
  color,
  align = 'right',
  lh,
  family,
  style,
  children,
  ...rest
}: TxtProps) {
  const { colors } = useAppTheme()
  const resolvedLh =
    lh === undefined
      ? lineHeight[size]
      : typeof lh === 'number'
        ? undefined
        : lineHeight[lh]
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: family ? font[family] : font[weight],
          fontSize: fontSize[size],
          lineHeight: resolvedLh,
          color: color ?? colors.foreground,
          textAlign: 'right',
          writingDirection: 'rtl',
        },
        align === 'right' ? null : { textAlign: align },
        typeof lh === 'number' ? { lineHeight: lh } : null,
        style,
      ]}
    >
      {children}
    </Text>
  )
}

/* -------------------------------------------------------------------------- */
/* Button                                                                      */
/* -------------------------------------------------------------------------- */

export type ButtonVariant =
  | 'default'
  | 'outline'
  | 'secondary'
  | 'ghost'
  | 'destructive'
  | 'link'
export type ButtonSize = 'default' | 'sm' | 'xs' | 'lg' | 'icon' | 'icon-sm' | 'icon-lg'

const buttonHeights: Record<ButtonSize, number> = {
  default: 32,
  sm: 28,
  xs: 24,
  lg: 36,
  icon: 32,
  'icon-sm': 28,
  'icon-lg': 36,
}

const buttonTextSize: Record<ButtonSize, keyof typeof fontSize> = {
  default: 'sm',
  sm: 'xs',
  xs: 'xs',
  lg: 'sm',
  icon: 'sm',
  'icon-sm': 'sm',
  'icon-lg': 'sm',
}

const buttonRadius: Record<ButtonSize, number> = {
  default: radius.lg,
  sm: radius.md,
  xs: radius.md,
  lg: radius.lg,
  icon: radius.lg,
  'icon-sm': radius.md,
  'icon-lg': radius.lg,
}

export function useButtonColors(variant: ButtonVariant) {
  const { colors } = useAppTheme()
  switch (variant) {
    case 'outline':
      return { bg: colors.background, fg: colors.foreground, border: colors.border }
    case 'secondary':
      return { bg: colors.secondary, fg: colors.secondaryForeground, border: 'transparent' }
    case 'ghost':
      return { bg: 'transparent', fg: colors.foreground, border: 'transparent' }
    case 'destructive':
      return {
        bg: colors.destructive === '#e7000b' ? 'rgba(231,0,11,0.1)' : 'rgba(255,100,103,0.2)',
        fg: colors.destructive,
        border: 'transparent',
      }
    case 'link':
      return { bg: 'transparent', fg: colors.primary, border: 'transparent' }
    default:
      return { bg: colors.primary, fg: colors.primaryForeground, border: 'transparent' }
  }
}

type ButtonProps = Omit<PressableProps, 'style'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  title?: string
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  textStyle?: StyleProp<TextStyle>
  fullWidth?: boolean
}

export function Button({
  variant = 'default',
  size = 'default',
  title,
  children,
  style,
  textStyle,
  fullWidth,
  ...rest
}: ButtonProps) {
  const { bg, fg, border } = useButtonColors(variant)
  const isIcon = size === 'icon' || size === 'icon-sm' || size === 'icon-lg'
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          height: buttonHeights[size],
          minWidth: isIcon ? buttonHeights[size] : undefined,
          paddingHorizontal: isIcon ? 0 : 10,
          gap: size === 'sm' || size === 'xs' || size === 'icon-sm' ? 4 : 6,
          borderRadius: buttonRadius[size],
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: border,
          backgroundColor: bg,
          opacity: rest.disabled ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : undefined,
        },
        style,
      ]}
    >
      {title ? (
        <Txt
          size={buttonTextSize[size]}
          weight="medium"
          color={fg}
          align="center"
          style={[size === 'sm' ? { fontSize: 12.8 } : null, textStyle]}
        >
          {title}
        </Txt>
      ) : (
        children
      )}
    </Pressable>
  )
}

/* -------------------------------------------------------------------------- */
/* Badge                                                                       */
/* -------------------------------------------------------------------------- */

export type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'ghost'

export function Badge({
  variant = 'default',
  children,
  style,
}: {
  variant?: BadgeVariant
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useAppTheme()
  const map: Record<BadgeVariant, { bg: string; fg: string; border: string }> = {
    default: { bg: colors.primary, fg: colors.primaryForeground, border: 'transparent' },
    secondary: { bg: colors.secondary, fg: colors.secondaryForeground, border: 'transparent' },
    outline: { bg: 'transparent', fg: colors.foreground, border: colors.border },
    destructive: { bg: colors.destructive, fg: colors.primaryForeground, border: 'transparent' },
    ghost: { bg: 'transparent', fg: colors.foreground, border: 'transparent' },
  }
  const c = map[variant]
  return (
    <View
      style={[
        {
          ...RTL,
          alignItems: 'center',
          justifyContent: 'center',
          height: 20,
          paddingHorizontal: 8,
          gap: 4,
          borderRadius: radius['4xl'],
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: c.border,
          backgroundColor: c.bg,
        },
        style,
      ]}
    >
      <Txt size="xs" weight="medium" color={c.fg} align="center">
        {children}
      </Txt>
    </View>
  )
}

/* -------------------------------------------------------------------------- */
/* Card                                                                        */
/* -------------------------------------------------------------------------- */

export function Card({
  children,
  style,
  padded = true,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  padded?: boolean
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={[
        {
          gap: padded ? 16 : undefined,
          borderRadius: radius.xl,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor:
            colors.background === '#ffffff' ? 'rgba(10,10,10,0.1)' : 'rgba(250,250,250,0.1)',
          padding: padded ? 16 : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** A website "bordered" panel: `rounded-xl border bg-card` (no ring). */
export function Panel({
  children,
  style,
  padding = 24,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  padding?: number
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={[
        {
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          padding,
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

/* -------------------------------------------------------------------------- */
/* Input                                                                       */
/* -------------------------------------------------------------------------- */

type InputProps = React.ComponentProps<typeof TextInput> & {
  height?: number
  textSize?: keyof typeof fontSize
  paddingStart?: number
  style?: StyleProp<TextStyle>
}

export function Input({ height = 32, textSize = 'sm', style, ...rest }: InputProps) {
  const { colors } = useAppTheme()
  return (
    <TextInput
      {...rest}
      placeholderTextColor={colors.mutedForeground}
      style={[
        {
          height,
          width: '100%',
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.input,
          backgroundColor:
            colors.background === '#0a0a0a' ? 'rgba(255,255,255,0.045)' : 'transparent',
          paddingHorizontal: 10,
          paddingVertical: 4,
          fontSize: fontSize[textSize],
          lineHeight: lineHeight[textSize],
          fontFamily: font.regular,
          color: colors.foreground,
          textAlign: 'right',
          writingDirection: 'rtl',
        },
        style,
      ]}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* Progress                                                                    */
/* -------------------------------------------------------------------------- */

export function Progress({
  value,
  height = 4,
  style,
  trackColor,
  indicatorColor,
}: {
  value: number
  height?: number
  style?: StyleProp<ViewStyle>
  trackColor?: string
  indicatorColor?: string
}) {
  const { colors } = useAppTheme()
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <View
      style={[
        {
          height,
          width: '100%',
          borderRadius: radius.full,
          backgroundColor: trackColor ?? colors.muted,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <View
        style={{
          height: '100%',
          width: `${clamped}%`,
          backgroundColor: indicatorColor ?? colors.primary,
        }}
      />
    </View>
  )
}

/* -------------------------------------------------------------------------- */
/* Separator                                                                   */
/* -------------------------------------------------------------------------- */

export function Separator({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme()
  return (
    <View style={[{ height: 1, width: '100%', backgroundColor: colors.border }, style]} />
  )
}

/* -------------------------------------------------------------------------- */
/* Section heading (website `SectionTitle`)                                    */
/* -------------------------------------------------------------------------- */

export function SectionHeading({
  title,
  action,
  onAction,
}: {
  title: string
  action?: string
  onAction?: () => void
}) {
  const { colors } = useAppTheme()
  return (
    <View
      style={{
        ...RTL,
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
      }}
    >
      <Txt size="lg" weight="semibold" color={colors.foreground}>
        {title}
      </Txt>
      {action && onAction ? (
        <Pressable onPress={onAction} style={{ ...RTL, alignItems: 'center', gap: 4 }}>
          <Txt size="sm" color={colors.mutedForeground}>
            {action}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  )
}

export const iconSize = {
  xs: 12,
  sm: 14,
  base: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const
