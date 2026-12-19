import { Component, Fragment } from 'react'

// Only the renderer lives below this boundary. The game, bot and peer
// connection stay mounted even when WebKit takes the GPU context away.
export class SceneBoundary extends Component {
  state = {
    view: this.props.startFlat ? 'flat' : 'scene',
    hidden: document.hidden,
    generation: 0,
  }

  static getDerivedStateFromError() {
    return { view: 'failed' }
  }

  componentDidCatch(error) {
    console.error('3D view stopped', error)
  }

  componentDidMount() {
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('pageshow', this.pageShow)
  }

  componentWillUnmount() {
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('pageshow', this.pageShow)
    this.attach(null)
  }

  visibility = () => {
    if (document.hidden) this.setState({ hidden: true })
    else this.resume()
  }

  pageShow = (event) => {
    if (event.persisted && !document.hidden) this.resume()
  }

  resume = () => {
    this.setState(({ view, generation }) => ({
      hidden: false,
      view: view === 'lost' ? 'scene' : view,
      generation: generation + 1,
    }))
  }

  attach = (canvas) => {
    this.canvas?.removeEventListener('webglcontextlost', this.lost)
    this.canvas = canvas
    canvas?.addEventListener('webglcontextlost', this.lost)
  }

  lost = (event) => {
    event.preventDefault()
    const { generation } = this.state
    // A restoration can arrive on the detached canvas. Ignore it if the
    // player has since retried or deliberately chosen to stay in 2D.
    event.target.addEventListener('webglcontextrestored', () => {
      if (this.state.generation === generation && this.state.view === 'lost') this.retry()
    }, { once: true })
    this.setState({ view: 'lost' })
  }

  retry = () => this.setState(({ generation }) => ({ view: 'scene', generation: generation + 1 }))
  use2D = () => this.setState({ view: 'flat' })

  render() {
    const { view, hidden, generation } = this.state
    if (view !== 'scene') return this.props.fallback(this.retry, view !== 'flat', this.use2D)
    if (hidden) return null
    return (
      <Fragment key={generation}>
        {this.props.children({ canvasRef: this.attach, onUse2D: this.use2D })}
      </Fragment>
    )
  }
}
