import { useEffect, useRef, useState } from 'react'
import { parseFenBoard, squareLocalPosition } from './boardGeometry'

let nextId = 1

// Diffs successive board positions and keeps a stable id per piece so moves
// can be animated as a slide instead of a hard cut. Big diffs (new game,
// undo, loading a different position) fall back to an instant snap.
export function useAnimatedPieces(fen, orientation) {
  const [pieces, setPieces] = useState([])
  const squareToIdRef = useRef(new Map())
  const prevFenRef = useRef(null)

  useEffect(() => {
    if (fen === prevFenRef.current) return
    const board = parseFenBoard(fen)
    const squareToId = squareToIdRef.current

    if (prevFenRef.current === null) {
      const initial = []
      squareToId.clear()
      for (const [square, piece] of Object.entries(board)) {
        const id = nextId++
        squareToId.set(square, id)
        initial.push({ id, type: piece.type, color: piece.color, square, animate: false })
      }
      setPieces(initial)
      prevFenRef.current = fen
      return
    }

    const prevBoard = parseFenBoard(prevFenRef.current)
    const departures = []
    const arrivals = []
    const allSquares = new Set([...Object.keys(prevBoard), ...Object.keys(board)])
    for (const square of allSquares) {
      const before = prevBoard[square]
      const after = board[square]
      if (before && !after) departures.push({ square, piece: before })
      else if (!before && after) arrivals.push({ square, piece: after })
      else if (before && after && (before.type !== after.type || before.color !== after.color)) {
        departures.push({ square, piece: before })
        arrivals.push({ square, piece: after })
      }
    }

    const tooBigToAnimate = departures.length + arrivals.length > 4
    const moves = []
    const usedArrivals = new Set()
    for (const dep of departures) {
      const matchIdx = arrivals.findIndex(
        (a, i) => !usedArrivals.has(i) && a.piece.type === dep.piece.type && a.piece.color === dep.piece.color,
      )
      if (matchIdx !== -1) {
        usedArrivals.add(matchIdx)
        moves.push({ from: dep.square, to: arrivals[matchIdx].square, piece: arrivals[matchIdx].piece })
      }
    }
    const unmatchedDepartures = departures.filter((d) => !moves.some((m) => m.from === d.square))
    const unmatchedArrivals = arrivals.filter((_, i) => !usedArrivals.has(i))
    // Pair any leftovers positionally (covers promotion: pawn type changes on arrival).
    const extra = Math.min(unmatchedDepartures.length, unmatchedArrivals.length)
    for (let i = 0; i < extra; i += 1) {
      moves.push({ from: unmatchedDepartures[i].square, to: unmatchedArrivals[i].square, piece: unmatchedArrivals[i].piece })
    }
    const removedSquares = unmatchedDepartures.slice(extra).map((d) => d.square)
    const addedSquares = unmatchedArrivals.slice(extra).map((a) => a.square)

    if (tooBigToAnimate) {
      const snapped = []
      squareToId.clear()
      for (const [square, piece] of Object.entries(board)) {
        const id = nextId++
        squareToId.set(square, id)
        snapped.push({ id, type: piece.type, color: piece.color, square, animate: false })
      }
      setPieces(snapped)
      prevFenRef.current = fen
      return
    }

    // Clear stale ids first: a capture's `to` square is exactly the
    // departed piece's old square (e.g. hxg5 departs the bishop at g5
    // while the pawn's move also arrives at g5) — deleting removedSquares
    // *after* applying moves would wipe out the id the move just set
    // there, since both operations key off the same square string,
    // leaving the capturing piece with an undefined id (and React's
    // "missing/duplicate key" warning on the piece list).
    for (const square of removedSquares) squareToId.delete(square)
    for (const move of moves) {
      const id = squareToId.get(move.from)
      if (id !== undefined) {
        squareToId.delete(move.from)
        squareToId.set(move.to, id)
      }
    }
    for (const square of addedSquares) squareToId.set(square, nextId++)

    const next = []
    for (const [square, piece] of Object.entries(board)) {
      const id = squareToId.get(square)
      next.push({ id, type: piece.type, color: piece.color, square, animate: true })
    }
    setPieces(next)
    prevFenRef.current = fen
  }, [fen])

  return pieces.map((p) => ({ ...p, position: squareLocalPosition(p.square, orientation) }))
}
