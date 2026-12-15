// Every *.json in this folder is a lesson of type "opening" (see schema notes
// in scripts/validate-lessons.mjs). New files just need to exist here — no
// code change needed to register them.
const modules = import.meta.glob('./*.json', { eager: true })

export const openings = Object.values(modules)
  .map((mod) => mod.default ?? mod)
  .sort((a, b) => a.popularity - b.popularity)

export function getOpeningById(id) {
  return openings.find((opening) => opening.id === id)
}
