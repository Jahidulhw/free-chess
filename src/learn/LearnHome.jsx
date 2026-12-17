import { useMemo, useState } from 'react'
import { openings } from '../data/openings'
import { endgames } from '../data/endgames'

const OPENING_CATEGORY_LABELS = {
  white: 'White Openings',
  'black-vs-e4': 'Black vs 1.e4',
  'black-vs-d4': 'Black vs 1.d4',
  trap: 'Traps',
}
const OPENING_CATEGORY_ORDER = ['white', 'black-vs-e4', 'black-vs-d4', 'trap']

const OPENING_FILTERS = [
  { key: 'white', label: 'White', test: (o) => o.category === 'white' },
  { key: 'black', label: 'Black', test: (o) => o.category === 'black-vs-e4' || o.category === 'black-vs-d4' },
  { key: 'vs-e4', label: 'vs e4', test: (o) => o.category === 'black-vs-e4' },
  { key: 'vs-d4', label: 'vs d4', test: (o) => o.category === 'black-vs-d4' },
  { key: 'gambit', label: 'Gambits', test: (o) => o.tags?.includes('gambit') },
  { key: 'trap', label: 'Traps', test: (o) => o.category === 'trap' },
]

const ENDGAME_CATEGORY_LABELS = {
  'basic-mates': 'Basic Mates',
  'king-pawn': 'King & Pawn',
  rook: 'Rook Endings',
  'minor-pieces': 'Minor Pieces',
  queen: 'Queen Endings',
  practical: 'Practical Ideas',
}
const ENDGAME_CATEGORY_ORDER = ['basic-mates', 'king-pawn', 'rook', 'minor-pieces', 'queen', 'practical']

const ENDGAME_CATEGORY_FILTERS = ENDGAME_CATEGORY_ORDER.map((key) => ({
  key: `category:${key}`,
  label: ENDGAME_CATEGORY_LABELS[key],
  test: (e) => e.category === key,
}))
const ENDGAME_DIFFICULTY_FILTERS = ['beginner', 'intermediate', 'advanced'].map((key) => ({
  key: `difficulty:${key}`,
  label: key[0].toUpperCase() + key.slice(1),
  test: (e) => e.difficulty === key,
}))
const ENDGAME_FILTERS = [...ENDGAME_CATEGORY_FILTERS, ...ENDGAME_DIFFICULTY_FILTERS]

function useFilteredGroups({ items, filters, categoryLabels, categoryOrder, search, activeFilters }) {
  return useMemo(() => {
    const query = search.trim().toLowerCase()
    const matching = items.filter((item) => {
      const matchesSearch =
        query === '' || item.title.toLowerCase().includes(query) || (item.eco ?? '').toLowerCase().includes(query)
      if (!matchesSearch) return false
      if (activeFilters.size === 0) return true
      return filters.some((filter) => activeFilters.has(filter.key) && filter.test(item))
    })

    const groups = categoryOrder
      .map((key) => ({ key, label: categoryLabels[key], items: matching.filter((item) => item.category === key) }))
      .filter((group) => group.items.length > 0)

    return groups
  }, [items, filters, categoryLabels, categoryOrder, search, activeFilters])
}

function FilterBar({ search, onSearch, filters, activeFilters, onToggleFilter }) {
  return (
    <div className="learn-home__controls">
      <input
        type="search"
        className="learn-home__search"
        placeholder="Search by name or ECO…"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      <div className="learn-home__filters">
        {filters.map((filter) => (
          <button
            key={filter.key}
            type="button"
            className={activeFilters.has(filter.key) ? 'active' : ''}
            onClick={() => onToggleFilter(filter.key)}
          >
            {filter.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function OpeningsTab({ onStart }) {
  const [search, setSearch] = useState('')
  const [activeFilters, setActiveFilters] = useState(() => new Set())

  function toggleFilter(key) {
    setActiveFilters((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const groups = useFilteredGroups({
    items: openings,
    filters: OPENING_FILTERS,
    categoryLabels: OPENING_CATEGORY_LABELS,
    categoryOrder: OPENING_CATEGORY_ORDER,
    search,
    activeFilters,
  })

  return (
    <>
      <FilterBar
        search={search}
        onSearch={setSearch}
        filters={OPENING_FILTERS}
        activeFilters={activeFilters}
        onToggleFilter={toggleFilter}
      />
      {groups.length === 0 && <p className="learn-home__empty">No openings match.</p>}
      {groups.map((group) => (
        <section key={group.key} className="learn-home__group">
          <h3 className="learn-home__group-title">{group.label}</h3>
          <div className="learn-home__list">
            {group.items.map((opening) => (
              <div key={opening.id} className="lesson-card">
                <div className="lesson-card__info">
                  <h3>{opening.title}</h3>
                  {opening.eco && <span className="lesson-card__eco">{opening.eco}</span>}
                  <p>{opening.intro}</p>
                </div>
                <div className="lesson-card__actions">
                  <button type="button" onClick={() => onStart(opening.id, 'learn')}>
                    Learn
                  </button>
                  <button type="button" onClick={() => onStart(opening.id, 'practice')}>
                    Practice
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

function EndgamesTab({ onStart }) {
  const [search, setSearch] = useState('')
  const [activeFilters, setActiveFilters] = useState(() => new Set())

  function toggleFilter(key) {
    setActiveFilters((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const groups = useFilteredGroups({
    items: endgames,
    filters: ENDGAME_FILTERS,
    categoryLabels: ENDGAME_CATEGORY_LABELS,
    categoryOrder: ENDGAME_CATEGORY_ORDER,
    search,
    activeFilters,
  })

  return (
    <>
      <FilterBar
        search={search}
        onSearch={setSearch}
        filters={ENDGAME_FILTERS}
        activeFilters={activeFilters}
        onToggleFilter={toggleFilter}
      />
      {groups.length === 0 && <p className="learn-home__empty">No endgames match.</p>}
      {groups.map((group) => (
        <section key={group.key} className="learn-home__group">
          <h3 className="learn-home__group-title">{group.label}</h3>
          <div className="learn-home__list">
            {group.items.map((endgame) => {
              // Learn/Practice walk each position's scripted `line`; a
              // position without one would leave those modes doing nothing,
              // so only offer them once every position has a line. Challenge
              // (free play against the tablebase) doesn't need a line.
              const hasEveryLine = endgame.positions.every((p) => Array.isArray(p.line) && p.line.length > 0)
              return (
                <div key={endgame.id} className="lesson-card">
                  <div className="lesson-card__info">
                    <h3>{endgame.title}</h3>
                    <span className={`lesson-card__badge lesson-card__badge--${endgame.difficulty}`}>
                      {endgame.difficulty}
                    </span>
                    <span className="lesson-card__eco">
                      {endgame.positions.length} position{endgame.positions.length === 1 ? '' : 's'}
                    </span>
                    <p>{endgame.intro}</p>
                  </div>
                  <div className="lesson-card__actions">
                    {hasEveryLine && (
                      <>
                        <button type="button" onClick={() => onStart(endgame.id, 'learn')}>
                          Learn
                        </button>
                        <button type="button" onClick={() => onStart(endgame.id, 'practice')}>
                          Practice
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => onStart(endgame.id, 'challenge')}>
                      Challenge
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}

export function LearnHome({ onStartOpening, onStartEndgame }) {
  const [tab, setTab] = useState('openings')

  return (
    <div className="learn-home">
      <div className="learn-home__tabs">
        <button type="button" className={tab === 'openings' ? 'active' : ''} onClick={() => setTab('openings')}>
          Openings
        </button>
        <button type="button" className={tab === 'endgames' ? 'active' : ''} onClick={() => setTab('endgames')}>
          Endgames
        </button>
      </div>
      {tab === 'openings' ? <OpeningsTab onStart={onStartOpening} /> : <EndgamesTab onStart={onStartEndgame} />}
    </div>
  )
}
