// The lobby swatches use the same palette for procedural and GLB avatars.
export const CHARACTERS = [
  {
    id: 'watchman',
    name: 'Night Watchman',
    blurb: 'Old guard of the building. Flat cap, heavy coat.',
    skin: '#c9a184',
    shirt: '#22304a',
    pants: '#1b1d22',
    shoes: '#120d0a',
    accent: '#3a2a1c',
    headwear: 'cap',
    eyes: 'normal',
  },
  {
    id: 'stranger',
    name: 'Hooded Stranger',
    blurb: 'Nobody has seen the face. Only the eyes.',
    skin: '#0a0a0a',
    shirt: '#2a2a2c',
    pants: '#18181a',
    shoes: '#0d0d0d',
    accent: '#2a2a2c',
    headwear: 'hood',
    eyes: 'glow',
    eyeColor: '#ff5a3c',
  },
  {
    id: 'rohan',
    name: 'Rohan',
    blurb: 'Dark curls, a thin mustache and a plain navy tee.',
    model: '/realism/models/players/Rohan.glb',
    items: ['sandwich', 'controller', 'vape'],
    skin: '#b77552',
    shirt: '#1a2b53',
    pants: '#384458',
    shoes: '#dfdbca',
    accent: '#21191a',
    headwear: 'none',
    eyes: 'normal',
  },
  {
    id: 'tahsan',
    name: 'Tahsan',
    blurb: 'Black fringe, an oversized VYRAKU tee and cream trousers.',
    model: '/realism/models/players/Tahsan.glb',
    items: ['weights', 'spray', 'mirror'],
    skin: '#603a27',
    shirt: '#2c2c2e',
    shortSleeves: true,
    pants: '#e8d6bc',
    shoes: '#f5f1e9',
    accent: '#19171d',
    headwear: 'none',
    eyes: 'normal',
  },
  {
    id: 'talha',
    name: 'Talha',
    blurb: 'Center-parted hair, a trimmed beard and a red quarter-zip.',
    model: '/realism/models/players/RedZip.glb',
    items: ['muha', 'geekbar'],
    skin: '#603a27',
    shirt: '#b81a31',
    shortSleeves: true,
    pants: '#1e1d22',
    shoes: '#e8e4dc',
    accent: '#121216',
    headwear: 'none',
    eyes: 'normal',
  },
]

export const DEFAULT_CHARACTER_ID = CHARACTERS[0].id

export function getCharacter(id) {
  // Saved profiles and older peers may still use the original IDs.
  const characterId = id === 'name' ? 'rohan' : id === 'red-zip' ? 'talha' : id
  return CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0]
}
