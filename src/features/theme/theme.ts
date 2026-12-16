/** Theme choice, saved in localStorage. "system" follows the device setting. */
export type ThemeChoice = 'light' | 'dark' | 'system'
export const THEME_KEY = 'scout-theme'

/**
 * Runs inline in <head> before first paint, so a dark page never flashes
 * light. Keep it tiny and dependency-free; it is stringified as-is.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var c=localStorage.getItem('${THEME_KEY}');var d=c==='dark'||(c!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

export function readChoice(): ThemeChoice {
  try {
    const c = localStorage.getItem(THEME_KEY)
    return c === 'light' || c === 'dark' ? c : 'system'
  } catch {
    return 'system'
  }
}

export function systemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** Save the choice and apply it to <html> right away. */
export function applyChoice(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    /* private mode: still applies for this page */
  }
  const dark = choice === 'dark' || (choice === 'system' && systemPrefersDark())
  document.documentElement.classList.toggle('dark', dark)
}
