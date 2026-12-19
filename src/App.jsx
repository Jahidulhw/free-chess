import { useEffect, useRef, useState } from 'react'
import { HomeScreen } from './home/HomeScreen'
import { LocalTwoPlayer } from './modes/LocalTwoPlayer'
import { VsBot } from './modes/VsBot'
import { OnlineTwoPlayer } from './online/OnlineTwoPlayer'
import { LearnSection } from './learn/LearnSection'
import { ThemeProvider } from './theme/ThemeContext'
import { MusicProvider, useMusic } from './music/MusicContext'
import { MiniPlayer } from './music/MiniPlayer'
import { RealismProvider } from './realism/RealismContext'
import { test3D } from './realism/sceneDiagnostics'
import { ControlModeButton } from './realism/ControlModeButton'
import { InstallTip } from './InstallTip'
import './App.css'
import './responsive.css'

const MODES = {
  home: { label: 'Home', Component: HomeScreen },
  bot: { label: 'Vs Bot', Component: VsBot },
  online: { label: 'Online', multiplayer: true, Component: OnlineTwoPlayer },
  local: { label: 'Local', multiplayer: true, Component: LocalTwoPlayer, hidden: true },
  learn: { label: 'Learn', Component: LearnSection },
}

function AppShell() {
  // A join link (?join=code) opens straight into online play
  const [mode, setMode] = useState(() =>
    new URLSearchParams(window.location.search).has('join') ? 'online' : test3D ? 'bot' : 'home',
  )
  const { Component } = MODES[mode]
  const { playlist } = useMusic()
  const app = useRef(null)

  // An on-screen keyboard can shrink the visual viewport without changing
  // the layout viewport. Leave pinch zoom entirely under browser control.
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function fit() {
      if (viewport.scale === 1) app.current.style.setProperty('--visible-height', viewport.height + 'px')
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])

  return (
    <div ref={app} className={`app${playlist.length > 0 ? ' app--with-player' : ''}`}>
      <header className="app__header">
        <h1>Mahi Chess</h1>
        {mode === 'home' && <ControlModeButton />}
        <nav className="mode-select" aria-label="Game modes">
          {Object.entries(MODES)
            .filter(([key, { hidden }]) => !hidden || key === mode)
            .map(([key, { label, multiplayer }]) => (
            <button
              key={key}
              type="button"
              className={key === mode ? 'active' : ''}
              aria-current={key === mode ? 'page' : undefined}
              onClick={() => setMode(key)}
            >
              {label}{multiplayer && <span> 2-player</span>}
            </button>
          ))}
        </nav>
        {!test3D && <InstallTip key={mode} />}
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
