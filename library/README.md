# YouPew mesh library (PS2 style)

A shared set of meshes a custom YouPew game can pull from for its enemies, weapons and level pieces.
Every mesh here is a library model the game already uses (see CREDITS.txt), rebuilt with about four times
the triangles so it reads like a PS2 game instead of a PS1 game: rounder limbs, heads and faces, softer
edges on guns, cars and props. Hard edges that the original artist made sharp stay sharp.

Open `library/index.html` on the site to compare each mesh with the one the game uses today
(drag to turn it, tick Wireframe to see the triangles).

## Files

- `ps2_models.json` holds the meshes. It has exactly the same layout as `models.json` at the repo root,
  so the game's loader reads it unchanged, and it draws from the same texture sheet, `models.png`.
- `catalog.json` lists every mesh: id, name, group (enemies, weapons, player, level), kind, size in metres,
  triangle count before and after, tags, the character rig, and the source pack with its licence.
- `tools/` rebuilds the library: `python3 library/tools/build.py models.json library/ps2_models.json`,
  then `python3 library/tools/catalog.py models.json library/ps2_models.json library/catalog.json`.

## Level kits (library/level/)

Four kits converted from free packs by Elbolilloduro (models CC0). Each kit is one mesh file plus its own texture sheet,
so a game loads only the kits it uses.

| Kit | Files | Objects | What's in it |
|---|---|---|---|
| City buildings | level/buildings.json, .webp | 10 | city blocks with shopfronts, 12 to 26 m tall (about 4 to 8 storeys) |
| Trees | level/trees.json, .webp | 8 | trees 4.5 to 20 m tall, branch cards with see-through leaves |
| Village house and furniture | level/interior.json, .webp | 95 | a furnished bungalow shell, beds, chairs, sofas, kitchen, lamps, food, radios |
| Abandoned house and contents | level/abandoned.json, .webp | 80 | a whole house with pool and patio (44 by 49 m with its yard), a van, old furniture, boxes, rubbish |

Every kit model is one rigid part, in metres, Y up, origin at the centre of its floor, with half sizes `hx`, `hz` and height `hy`
(the same fields the street props use). Draw it like a street prop (`mdlS`), with the kit's sheet bound instead of models.png
and `uMS` set to the kit's `aw`, `ah`. Curved pieces got one level of smoothing; flat walls and boxes were left as they were,
because extra triangles on a flat wall change nothing on screen. The textures came with the packs: use them inside games, don't
hand them out as a texture pack.

## Using it in a custom game

1. Pick the meshes from `catalog.json` by group and tags (for example every `enemies` entry tagged `zombie`).
2. Load `library/ps2_models.json` where the game loads `models.json` today (`mdlLoad` in index.html).
   Ids are the same, so `drawChar`, `gunMdl`, `mdlS` and the zombie gibs work without other changes.
3. Every part now also carries `bind`: the offset that puts its vertices into one shared rest pose.
   Characters use their joint position; the forearms of the first-person arms sit one forearm length below the hand.

## Triangle budgets

| Kind | Budget | Rule |
|---|---|---|
| Enemies | 3,500 to 6,500 | one level of smoothing subdivision |
| Weapons, first person | up to 8,000 | subdivided unless already past PS2 detail |
| Weapons held by enemies | about 1,650 | subdivided, edges softened a little |
| Cars | 1,200 to 1,900 | subdivided, panel edges kept sharp |
| Props | 170 to 900 | subdivided, hard corners kept |

The first-person assault rifle (7,705) and SMG (2,877) were already at PS2 detail, so they are unchanged.

| Mesh | id | Before | After |
|---|---|---|---|
| Soldier A | `sol0` | 892 | 3,568 |
| Soldier B | `sol1` | 896 | 3,584 |
| Soldier C | `sol2` | 896 | 3,584 |
| Soldier D | `sol3` | 928 | 3,712 |
| Soldier E (heavy) | `sol4` | 988 | 3,952 |
| Soldier F | `sol5` | 892 | 3,568 |
| Zombie A | `zom0` | 868 | 3,472 |
| Zombie B | `zom1` | 896 | 3,584 |
| Zombie C | `zom2` | 1,406 | 5,624 |
| Zombie D (hunched) | `zom3` | 1,616 | 6,464 |
| Zombie E (big) | `zom4` | 1,306 | 5,224 |
| Zombie F | `zom5` | 878 | 3,512 |
| Assault rifle (first person) | `rifle` | 7,705 | 7,705 |
| Assault rifle (held by enemies) | `rifle_l` | 414 | 1,656 |
| Pump shotgun (first person) | `shotgun` | 1,668 | 6,672 |
| Pump shotgun (held by enemies) | `shotgun_l` | 411 | 1,644 |
| Pistol (first person) | `pistol` | 1,955 | 7,820 |
| Pistol (held by enemies) | `pistol_l` | 417 | 1,668 |
| SMG (first person) | `smg` | 2,877 | 2,877 |
| SMG (held by enemies) | `smg_l` | 404 | 1,616 |
| First-person gloved arms | `arms` | 1,012 | 4,048 |
| Car: sedan | `car0` | 438 | 1,752 |
| Car: hatchback | `car1` | 312 | 1,248 |
| Car: estate | `car2` | 472 | 1,888 |
| Car: small coupe | `car3` | 304 | 1,216 |
| Car: van | `car4` | 376 | 1,504 |
| Concrete jersey barrier | `jersey` | 44 | 176 |
| Jersey barrier (detailed) | `jersey2` | 126 | 504 |
| Traffic cone | `cone` | 84 | 336 |
| Traffic drum | `barrel` | 68 | 272 |
| Dumpster | `dumpster` | 224 | 896 |
| Bin | `trashcan` | 118 | 472 |
| Bin bags | `trashbag` | 94 | 376 |
| Road barrier | `barrier` | 112 | 448 |
| A-frame sign | `aframe` | 96 | 384 |
| Bollard | `bollard` | 56 | 224 |

## Adding meshes

Bake a new mesh into `models.json` the same way as the others (one rigid part per bone, per-corner UVs on
`models.png`), add its name to `tools/catalog.py`, then rerun the two commands above. Keep sources to free
libraries and record the pack and licence in CREDITS.txt.
