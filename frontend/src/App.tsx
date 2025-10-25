import { AuthProvider, MusicProvider } from './contexts'
import AppRouter from './router/AppRouter'
import InstallPrompt from './components/PWA/InstallPrompt'
import ConnectionStatus from './components/PWA/ConnectionStatus'
import UpdatePrompt from './components/PWA/UpdatePrompt'

function App() {
  return (
    <AuthProvider>
      <MusicProvider>
        <AppRouter />
        <InstallPrompt />
        <ConnectionStatus />
        <UpdatePrompt />
      </MusicProvider>
    </AuthProvider>
  )
}

export default App
