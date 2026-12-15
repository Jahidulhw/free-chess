import { useState } from 'react'
import { LocalTwoPlayer } from './modes/LocalTwoPlayer'
import { VsBot } from './modes/VsBot'
import { LearnSection } from './learn/LearnSection'
import './App.css'

const MODES = {
  bot: { label: 'Vs Bot', Component: VsBot },
  local: { label: 'Local 2-player', Component: LocalTwoPlayer },
  learn: { label: 'Learn', Component: LearnSection },
}

function App() {
  const [mode, setMode] = useState('bot')
  const { Component } = MODES[mode]

  return (
    <div className="app">
      <header className="app__header">
        <h1>Free Chess</h1>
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
    </div>
  )
}

export default App
