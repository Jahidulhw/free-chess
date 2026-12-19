import { useEffect, useRef } from 'react'

export function MoveList({ history }) {
  const rowsRef = useRef(null)

  useEffect(() => {
    const rows = rowsRef.current
    if (rows) rows.scrollTop = rows.scrollHeight
  }, [history.length])

  const pairs = []
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      number: i / 2 + 1,
      white: history[i]?.san,
      black: history[i + 1]?.san,
    })
  }

  return (
    <div className="move-list">
      <h2>Moves</h2>
      {pairs.length === 0 ? (
        <p className="move-list__empty">No moves yet</p>
      ) : (
        <ol ref={rowsRef} className="move-list__rows">
          {pairs.map((pair) => (
            <li key={pair.number} className="move-list__row">
              <span className="move-list__number">{pair.number}.</span>
              <span className="move-list__move">{pair.white}</span>
              <span className="move-list__move">{pair.black ?? ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
