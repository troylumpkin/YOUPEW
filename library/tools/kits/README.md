# Rebuilding the level kits

Sources: the four Elbolilloduro packs (Buildings, Trees PSX, Objects Interior (Village), Abandoned House), unpacked from their .rar files.
The pack files are not in the repo. Paths to them are at the top of convert.py and fix.py; change them to where you unpacked the packs.

1. `assimp export X.fbx X.glb` for the packs that have no .glb (Trees, Objects Interior), then `python3 fix.py X.glb TEXTURES_DIR X.gltf` to embed their textures.
2. `python3 convert.py OUT` picks the objects (drawers, doors and lids fold into their furniture; scene leftovers and near copies are dropped).
3. `python3 encode.py OUT` packs textures into one WebP sheet per kit, splits texture repeats so they fit the sheet, and smooths
   curved pieces (one subdivision level, only where it changes the shape; flat walls stay as they are).
4. Copy OUT_<kit>.json/.webp to library/level/<kit>.json/.webp and run `python3 catalog_level.py library/catalog.json`
   after `tools/catalog.py`.
