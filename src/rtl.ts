/**
 * The app is RTL-only: the root layout calls `I18nManager.forceRTL(true)` and
 * `AppShell` forces `direction: 'rtl'` on the page content.
 *
 * `I18nManager.isRTL` is always `false` on web, so layout and gesture math must
 * not depend on it. Use this constant instead.
 */
export const IS_RTL: boolean = true
