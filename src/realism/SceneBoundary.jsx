import { Component, useState } from 'react'
import { createDiagnostics, describeFailure, SceneDiagnostics, sceneError } from './sceneDiagnostics'

function ErrorDetails({ failure, error, diagnostics }) {
  const [{ message, report }] = useState(() => failure ?? describeFailure(error, diagnostics))
  const [status, setStatus] = useState('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="scene-error">
      {status === 'manual' ? (
        <textarea readOnly aria-label="Error details" value={report} onFocus={e => e.target.select()} />
      ) : <span role="alert">{message}</span>}
      {status === 'manual' ? <small>Tap text to select and copy</small> : (
        <button type="button" onClick={copy}>{status === 'copied' ? 'Copied' : 'Copy error details'}</button>
      )}
    </div>
  )
}

// Only the renderer lives below this boundary. The game, bot and peer
// connection stay mounted even when WebKit takes the GPU context away.
export class SceneBoundary extends Component {
  diagnostics = createDiagnostics(this.props.staged)

  state = {
    view: this.props.startFlat ? 'flat' : 'scene',
    hidden: document.hidden,
    generation: 0,
  }

  static getDerivedStateFromError(error) {
    return { view: 'failed', error }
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
    if (this.state.view === 'lost' || this.state.view === 'scene') this.retry()
    else this.setState({ hidden: false })
  }

  attach = (canvas) => {
    this.canvas?.removeEventListener('webglcontextlost', this.lost)
    this.canvas?.removeEventListener('webglcontextcreationerror', this.creationError)
    this.canvas = canvas
    canvas?.addEventListener('webglcontextlost', this.lost)
    canvas?.addEventListener('webglcontextcreationerror', this.creationError)
  }

  creationError = (event) => {
    if (event.statusMessage) this.diagnostics.creationMessage = event.statusMessage
  }

  lost = (event) => {
    event.preventDefault()
    const { generation } = this.state
    // A restoration can arrive on the detached canvas. Ignore it if the
    // player has since retried or deliberately chosen to stay in 2D.
    event.target.addEventListener('webglcontextrestored', () => {
      if (this.state.generation === generation && this.state.view === 'lost') this.retry()
    }, { once: true })
    const reason = event.statusMessage || 'The browser supplied no reason.'
    // Snapshot the pending files at the event, before teardown or a download
    // completing on the next tick changes the evidence.
    const error = sceneError('WebGL context loss', 'WebGL context lost. ' + reason)
    this.setState({ view: 'lost', failure: describeFailure(error, this.diagnostics) })
  }

  retry = () => {
    this.diagnostics = createDiagnostics(this.props.staged)
    this.setState(({ generation }) => ({
      view: 'scene', hidden: document.hidden, generation: generation + 1, error: null, failure: null,
    }))
  }
  use2D = () => this.setState({ view: 'flat', error: null, failure: null })

  render() {
    const { view, hidden, generation, error } = this.state
    if (view !== 'scene') return (
      <>
        {view !== 'flat' && <ErrorDetails failure={this.state.failure} error={error} diagnostics={this.diagnostics} />}
        {this.props.fallback(this.retry, view !== 'flat', this.use2D)}
      </>
    )
    if (hidden) return null
    return (
      <SceneDiagnostics.Provider key={generation} value={this.diagnostics}>
        {this.props.children({ canvasRef: this.attach, onUse2D: this.use2D })}
      </SceneDiagnostics.Provider>
    )
  }
}
