# MC Studio — Notes

AI-driven Minecraft animation studio built on Blockbench 5.2.4 (`GPL-3.0-or-later`).
Original editor by JannisX11 and contributors. Keep credits and publish source when distributing builds.

Live app: https://rohan-dora.github.io/MC-Studio/?studio

## Layout

- `js/studio/` — sandboxed Worker runtime, renderer, rig, items, text, FX, world, export, bake, prompt, and UI.
- `js/studio/vendor/` — vendored Mediabunny 1.66.8 (`MPL-2.0`).
- `css/phosphor.css`, `font/Phosphor.woff2` — Phosphor Icons (`MIT`).

## Current Limits

- Minecraft world save import is not implemented yet.
- No drag keyframe timeline yet; timing is edited in code, with export range and preview speed in **Settings**.
- **Bake to Blockbench** exports motion for a single player only (items, camera, and effects are excluded).
