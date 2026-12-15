// Every *.json in this folder is a lesson of type "endgame". Like
// src/data/openings, new files need no code change to be picked up.
const modules = import.meta.glob('./*.json', { eager: true })

export const endgames = Object.values(modules)
  .map((mod) => mod.default ?? mod)
  .sort((a, b) => a.popularity - b.popularity)

export function getEndgameById(id) {
  return endgames.find((endgame) => endgame.id === id)
}
