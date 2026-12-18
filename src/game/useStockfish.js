import { useCallback, useEffect, useRef, useState } from 'react'

const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js'
const MIN_ELO = 1320
const MAX_ELO = 2850

export function useStockfish() {
  const workerRef = useRef(null)
  const pendingRef = useRef(null) // { id, resolve, reject } | null — the one in-flight getBestMove request
  const nextRequestIdRef = useRef(0)
  // FIFO: one resolver per "isready" we've sent, so each "readyok" settles the right one.
  const readyWaitersRef = useRef([])
  // The promise for the most recently sent "isready". getBestMove awaits this
  // before posting "position"/"go", so it can never run ahead of a pending
  // stop()/newGame() flush.
  const readyFlushRef = useRef(null)
  const [isReady, setIsReady] = useState(false)

  const requestReadyFlush = useCallback(() => {
    let resolveFn
    const promise = new Promise((resolve) => {
      resolveFn = resolve
    })
    readyWaitersRef.current.push(resolveFn)
    readyFlushRef.current = promise
    return promise
  }, [])

  useEffect(() => {
    const worker = new Worker(ENGINE_URL)
    workerRef.current = worker

    worker.onmessage = (event) => {
      const line = typeof event.data === 'string' ? event.data : ''
      if (line === 'uciok') {
        worker.postMessage('isready')
        requestReadyFlush()
        return
      }
      if (line === 'readyok') {
        setIsReady(true)
        readyWaitersRef.current.shift()?.()
        return
      }
      // Centipawn/mate score from the search in progress, from the
      // perspective of whoever is to move in the position it was given —
      // tracked so evaluate() can report it once the search's bestmove
      // arrives (there is no other message that carries a "final" score).
      const scoreMatch = line.match(/^info .*\bscore (cp|mate) (-?\d+)/)
      if (scoreMatch && pendingRef.current) {
        const [, kind, valueStr] = scoreMatch
        const value = Number(valueStr)
        pendingRef.current.lastScore =
          kind === 'mate' ? Math.sign(value || 1) * (100000 - Math.abs(value) * 100) : value
      }
      const match = line.match(/^bestmove (\S+)/)
      if (match && pendingRef.current) {
        const pending = pendingRef.current
        pendingRef.current = null
        if (pending.kind === 'eval') pending.resolve(pending.lastScore)
        else pending.resolve(match[1])
      }
      // Otherwise this bestmove is the engine's forced reply to a stop() from
      // an aborted search — there's no pending request to resolve, so it's dropped.
    }

    worker.postMessage('uci')

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [requestReadyFlush])

  const setSkillLevel = useCallback((level) => {
    const worker = workerRef.current
    if (!worker) return
    const clamped = Math.max(0, Math.min(20, level))
    worker.postMessage(`setoption name Skill Level value ${clamped}`)
    const limited = clamped < 20
    worker.postMessage(`setoption name UCI_LimitStrength value ${limited}`)
    if (limited) {
      const elo = Math.round(MIN_ELO + (clamped / 20) * (MAX_ELO - MIN_ELO))
      worker.postMessage(`setoption name UCI_Elo value ${elo}`)
    }
  }, [])

  // Aborts the in-flight search. Stockfish still emits one final `bestmove`
  // for it, so we drop our resolver for it (pendingRef.current = null) and
  // then flush with isready/readyok: the engine guarantees that `bestmove`
  // is sent before it replies `readyok`, so by the time the gate opens, the
  // stale bestmove has already arrived (and been dropped, since there's no
  // pendingRef for it). getBestMove() waits on this same gate, so the next
  // "position"/"go" can never be sent — and no new pendingRef can be set —
  // until that drain has completed.
  const stop = useCallback(() => {
    const worker = workerRef.current
    if (!worker) return
    pendingRef.current = null
    worker.postMessage('stop')
    worker.postMessage('isready')
    requestReadyFlush()
  }, [requestReadyFlush])

  const newGame = useCallback(() => {
    const worker = workerRef.current
    if (!worker) return
    pendingRef.current = null
    worker.postMessage('stop')
    worker.postMessage('isready')
    requestReadyFlush()
    worker.postMessage('ucinewgame')
  }, [requestReadyFlush])

  const getBestMove = useCallback(async (fen, { moveTime = 500 } = {}) => {
    const worker = workerRef.current
    if (!worker) throw new Error('Engine not ready')
    if (readyFlushRef.current) {
      await readyFlushRef.current
    }
    const id = ++nextRequestIdRef.current
    return new Promise((resolve, reject) => {
      pendingRef.current = { id, resolve, reject, kind: 'move' }
      worker.postMessage(`position fen ${fen}`)
      worker.postMessage(`go movetime ${moveTime}`)
    })
  }, [])

  // A short, non-blocking search that resolves with a centipawn score
  // (from the perspective of whoever is to move in `fen`) instead of a
  // move — used for the realism-mode "blunder" detector. Like getBestMove,
  // only one search can be in flight at a time; call sequentially, not
  // concurrently with another getBestMove/evaluate.
  const evaluate = useCallback(async (fen, { moveTime = 150 } = {}) => {
    const worker = workerRef.current
    if (!worker) throw new Error('Engine not ready')
    if (readyFlushRef.current) {
      await readyFlushRef.current
    }
    const id = ++nextRequestIdRef.current
    return new Promise((resolve, reject) => {
      pendingRef.current = { id, resolve, reject, kind: 'eval', lastScore: 0 }
      worker.postMessage(`position fen ${fen}`)
      worker.postMessage(`go movetime ${moveTime}`)
    })
  }, [])

  return { isReady, setSkillLevel, getBestMove, evaluate, stop, newGame }
}
