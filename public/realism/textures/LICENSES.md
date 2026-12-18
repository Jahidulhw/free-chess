# Texture licenses

All textures in this folder are CC0 (public domain, free for any use, no
attribution required). Credits are listed anyway as a courtesy to the
authors.

## wall/ — "Dirty Concrete"
- Source: https://polyhaven.com/a/dirty_concrete
- Author: Rob Tuytel
- License: CC0
- Maps: diffuse, normal (OpenGL), roughness, ambient occlusion — 1K + 2K JPG

## floor/ — "Cracked Concrete"
- Source: https://polyhaven.com/a/cracked_concrete
- Author: Dimitrios Savva
- License: CC0
- Maps: diffuse, normal (OpenGL), roughness, ambient occlusion — 1K + 2K JPG

## metal/ — "Rusty Metal"
- Source: https://polyhaven.com/a/rusty_metal
- Author: Rob Tuytel
- License: CC0
- Maps: diffuse, normal (OpenGL), roughness, ambient occlusion — 1K + 2K JPG

## decals/leak/ — "Leaking 006"
- Source: https://ambientcg.com/a/Leaking006
- Author: ambientCG (Lennart Demes)
- License: CC0
- Maps: color, opacity — 1K PNG, used as a wall decal (map + alphaMap)

## The seated bot opponent
Not a texture, but noted here for completeness: the seated creature in the
far chair (src/realism/BotAvatar.jsx) is loaded from a real model,
`scripts/source/monster.glb` — 284 meshes / 8 materials, no skeleton or
textures. `scripts/process-monster.mjs` poses it into a seated, hunched
stance and merges it by material into the two files actually shipped,
`public/realism/models/monster-optimized.glb` (Medium/High) and
`monster-optimized-low.glb` (Low, simplified to ~40k triangles).
- Source: TODO — ask the project owner for the model's source/license.
- License: TODO
- Skin materials also reuse this folder's own `floor/` normal map (see
  above) as a subtle grime texture — no separate asset for that.
