import { Toaster } from 'sonner'
import { useTheme } from './context/ThemeContext'
import AppRoutes from './routes/AppRoutes'

export default function App() {
  const { isDark } = useTheme()
  return (
    <>
      <AppRoutes />
      <Toaster
        theme={isDark ? 'dark' : 'light'}
        position="top-right"
        richColors
        closeButton
        toastOptions={{
          style: {
            borderRadius: '12px',
            fontFamily: 'Inter, sans-serif',
            fontSize: '13px',
          },
        }}
      />
    </>
  )
}
