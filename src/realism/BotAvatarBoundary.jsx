import { Component } from 'react'

// Keep the room playable if loading a model fails. Online players can
// fall back to a simple figure and the bot can be omitted.
export class BotAvatarBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('Avatar failed to render, using the fallback:', error)
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null
    return this.props.children
  }
}
