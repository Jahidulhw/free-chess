import { Component } from 'react'

// A model/material problem in BotAvatar (bad GLB, missing attributes, a
// loader throw) should never blank the whole 3D room — the game is still
// playable without the bot rendered, so this swallows the error and just
// drops the bot instead of crashing RealismScene's whole <Canvas>.
export class BotAvatarBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('BotAvatar failed to render, hiding it instead of crashing the scene:', error)
  }

  render() {
    if (this.state.failed) return null
    return this.props.children
  }
}
