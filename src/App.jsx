import { useState } from 'react'
import { HomeScreen } from './home/HomeScreen'
import { LocalTwoPlayer } from './modes/LocalTwoPlayer'
import { VsBot } from './modes/VsBot'
import { OnlineTwoPlayer } from './online/OnlineTwoPlayer'
import { LearnSection } from './learn/LearnSection'
import { ThemeProvider } from './theme/ThemeContext'
import { MusicProvider, useMusic } from './music/MusicContext'
import { MiniPlayer } from './music/MiniPlayer'
import { RealismProvider } from './realism/RealismContext'
import './App.css'

const MODES = {
  home: { label: 'Home', Component: HomeScreen },
  bot: { label: 'Vs Bot', Component: VsBot },
  online: { label: 'Online 2-player', Component: OnlineTwoPlayer },
  local: { label: 'Local 2-player', Component: LocalTwoPlayer, hidden: true },
  learn: { label: 'Learn', Component: LearnSection },
}

function AppShell() {
  // A join link (?join=code) opens straight into online play
  const [mode, setMode] = useState(() =>
    new URLSearchParams(window.location.search).has('join') ? 'online' : 'home',
  )
  const { Component } = MODES[mode]
  const { playlist } = useMusic()

  return (
    <div className={`app${playlist.length > 0 ? ' app--with-player' : ''}`}>
      <header className="app__header">
        <h1>Mahi Chess</h1>
        <nav className="mode-select">
          {Object.entries(MODES)
            .filter(([key, { hidden }]) => !hidden || key === mode)
            .map(([key, { label }]) => (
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
        <Component key={mode} onPlayLocal={() => setMode('local')} />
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
