import { useCallback, useEffect, useRef, useState } from 'react'

const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js'
const MIN_ELO = 1320
const MAX_ELO = 2850

export function useStockfish() {
  const workerRef = useRef(null)
  const pendingRef = useRef(null)
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const worker = new Worker(ENGINE_URL)
    workerRef.current = worker

    worker.onmessage = (event) => {
      const line = typeof event.data === 'string' ? event.data : ''
      if (line === 'uciok') {
        worker.postMessage('isready')
        return
      }
      if (line === 'readyok') {
        setIsReady(true)
        return
      }
      const match = line.match(/^bestmove (\S+)/)
      if (match && pendingRef.current) {
        pendingRef.current.resolve(match[1])
        pendingRef.current = null
      }
    }

    worker.postMessage('uci')

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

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

  const getBestMove = useCallback((fen, { moveTime = 500 } = {}) => {
    const worker = workerRef.current
    if (!worker) return Promise.reject(new Error('Engine not ready'))
    return new Promise((resolve, reject) => {
      pendingRef.current = { resolve, reject }
      worker.postMessage(`position fen ${fen}`)
      worker.postMessage(`go movetime ${moveTime}`)
    })
  }, [])

  return { isReady, setSkillLevel, getBestMove }
}
