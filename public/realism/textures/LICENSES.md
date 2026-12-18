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

## The seated bot opponent: monster-v2
Not a texture, but noted here for completeness: the seated creature in the
far chair (src/realism/BotAvatar.jsx) is
`public/realism/models/monster-v2.glb`. It is original, generated entirely
in code by `scripts/build-monster-v2.py` for this project (signed-distance
body meshed with marching cubes, vertex colors, procedural eyes and teeth).
It uses no third-party models, textures or other artwork.
- License: N/A (original, project-owned asset)

### Previous model (kept in the repo, no longer loaded)
`public/realism/models/monster-optimized.glb` and `monster-optimized-low.glb`
were made by `scripts/process-monster.mjs` from `scripts/source/monster.glb`
(284 meshes / 8 materials, no skeleton or textures).
- Source: Generated with ChatGPT by Mahi, owned by the project author;
  output used under OpenAI's terms.
- License: N/A (project-owned, generated asset; no third-party artwork)

## The 3D chess pieces
Also not textures in this folder, but noted here: the realism board's
pieces (src/realism/Piece3D.jsx) are `public/realism/models/pieces/`
— king/queen/rook/bishop/knight/pawn `.glb` plus the shared
`light-wood.png` and `dark-wood.png`.
- Source: made with Codex for this project (models and both wood
  textures, originally embedded in each .glb). `scripts/pack-piece-models.mjs`
  moved the textures out into the two shared PNGs and indexed the geometry
  (lossless).
- License: N/A (project-owned, generated asset; no third-party artwork)
