import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { readSettings, writeSettings } from '../utils/storage'

const ThemeContext = createContext(null)

const getSystemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export function ThemeProvider({ children }) {
  const stored = readSettings()
  const [theme, setThemeState] = useState(stored?.theme || 'light')
  const [systemTheme, setSystemTheme] = useState(getSystemTheme)
  const resolvedTheme = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (event) => setSystemTheme(event.matches ? 'dark' : 'light')
    media.addEventListener?.('change', handler)
    return () => media.removeEventListener?.('change', handler)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', resolvedTheme === 'dark' ? '#08101c' : '#0b1b2e')
  }, [resolvedTheme])

  const setTheme = (next) => {
    setThemeState(next)
    const settings = readSettings() || {}
    writeSettings({ ...settings, theme: next })
  }

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme, isDark: resolvedTheme === 'dark' }),
    [theme, resolvedTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}
