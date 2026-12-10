/**
 * Visual auto-hide behavior for the Mushaf reader's audio panel.
 *
 * The panel fades and slides in from the bottom when playback becomes
 * available, hides itself after a period without screen interaction, and
 * toggles whenever the reader is tapped. This never stops playback or clears
 * recitation following — unlike `dismissPlayer()`, which is the explicit
 * close action and is intentionally left alone.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, useAnimatedValue } from 'react-native'
import type { GestureResponderEvent } from 'react-native'

const AUTO_HIDE_DELAY_MS = 5000
const SHOW_DURATION_MS = 260
const HIDE_DURATION_MS = 220
const HIDDEN_TRANSLATE_Y = 170
const TAP_MOVE_TOLERANCE = 12
const TAP_DURATION_LIMIT_MS = 500

type TouchStart = { x: number; y: number; at: number }

/**
 * @param available Whether the audio engine currently has a player to show.
 * @param shouldIgnoreTap Allows the screen to protect its own controls from
 * toggling the panel (header buttons, the panel itself, open sheets...).
 */
export function usePlayerAutoHide(
  available: boolean,
  shouldIgnoreTap: (x: number, y: number, panelVisible: boolean) => boolean,
) {
  const progress = useAnimatedValue(available ? 1 : 0)
  const [visible, setVisible] = useState(available)
  const visibleRef = useRef(available)
  const touchStart = useRef<TouchStart | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const updateVisible = useCallback((next: boolean) => {
    if (visibleRef.current === next) return
    visibleRef.current = next
    setVisible(next)
  }, [])

  const clearAutoHide = useCallback(() => {
    if (hideTimer.current === null) return
    clearTimeout(hideTimer.current)
    hideTimer.current = null
  }, [])

  const scheduleAutoHide = useCallback(() => {
    clearAutoHide()
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null
      updateVisible(false)
    }, AUTO_HIDE_DELAY_MS)
  }, [clearAutoHide, updateVisible])

  useEffect(() => {
    updateVisible(available)
  }, [available, updateVisible])

  useEffect(() => {
    progress.stopAnimation()
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? SHOW_DURATION_MS : HIDE_DURATION_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start()

    if (visible) scheduleAutoHide()
    else clearAutoHide()

    return () => {
      animation.stop()
      clearAutoHide()
    }
  }, [progress, visible, scheduleAutoHide, clearAutoHide])

  const onTouchStartCapture = useCallback((event: GestureResponderEvent) => {
    const { pageX, pageY, touches } = event.nativeEvent
    touchStart.current = touches.length === 1
      ? { x: pageX, y: pageY, at: Date.now() }
      : null
    // Any interaction restarts the idle countdown while the panel is up.
    if (visibleRef.current) scheduleAutoHide()
  }, [scheduleAutoHide])

  const onTouchEndCapture = useCallback((event: GestureResponderEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || !available) return

    const { pageX, pageY, touches } = event.nativeEvent
    // Wait until the last finger lifts; pinches and drags are not taps.
    if (touches.length > 0) return
    const dx = pageX - start.x
    const dy = pageY - start.y
    if (dx * dx + dy * dy > TAP_MOVE_TOLERANCE ** 2) return
    if (Date.now() - start.at > TAP_DURATION_LIMIT_MS) return
    if (shouldIgnoreTap(pageX, pageY, visibleRef.current)) return

    updateVisible(!visibleRef.current)
  }, [available, shouldIgnoreTap, updateVisible])

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [HIDDEN_TRANSLATE_Y, 0],
    extrapolate: 'clamp',
  })
  const animatedStyle = {
    opacity: progress,
    transform: [{ translateY }],
  }

  return { animatedStyle, visible, onTouchStartCapture, onTouchEndCapture }
}
