import { useState } from 'react'
import { HomeScreen } from './home/HomeScreen'
import { LocalTwoPlayer } from './modes/LocalTwoPlayer'
import { VsBot } from './modes/VsBot'
import { LearnSection } from './learn/LearnSection'
import { ThemeProvider } from './theme/ThemeContext'
import { MusicProvider, useMusic } from './music/MusicContext'
import { MiniPlayer } from './music/MiniPlayer'
import { RealismProvider } from './realism/RealismContext'
import './App.css'

const MODES = {
  home: { label: 'Home', Component: HomeScreen },
  bot: { label: 'Vs Bot', Component: VsBot },
  local: { label: 'Local 2-player', Component: LocalTwoPlayer },
  learn: { label: 'Learn', Component: LearnSection },
}

function AppShell() {
  const [mode, setMode] = useState('home')
  const { Component } = MODES[mode]
  const { playlist } = useMusic()

  return (
    <div className={`app${playlist.length > 0 ? ' app--with-player' : ''}`}>
      <header className="app__header">
        <h1>Mahi Chess</h1>
        <nav className="mode-select">
          {Object.entries(MODES).map(([key, { label }]) => (
            <button
              key={key}
              type="button"
              className={key === mode ? 'active' : ''}
              onClick={() => setMode(key)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <Component key={mode} />
      </main>
      <MiniPlayer />
    </div>
  )
}

function App() {
  return (
    <ThemeProvider>
      <MusicProvider>
        <RealismProvider>
          <AppShell />
        </RealismProvider>
      </MusicProvider>
    </ThemeProvider>
  )
}

export default App
