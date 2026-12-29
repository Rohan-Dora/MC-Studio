# MC Studio

**Live App:** https://rohan-dora.github.io/MC-Studio/  
**Open Studio directly:** https://rohan-dora.github.io/MC-Studio/?studio

AI-driven Minecraft animation studio in the browser — describe a scene, paste the AI-generated code, preview in 3D, and export video.

## Workflow

1. **AI** tab → write your idea → **Copy AI prompt** → paste into any AI chat.
2. **Code** tab → **Paste** the reply (runs automatically).
3. **Assets** tab → add 64×64 PNG skins (`vex.png` → `skin: 'vex'`) and audio.
4. **AI** tab → **Make review sheet** to send a 12-frame grid back to your AI for fixes.
5. **Export** → MP4 (H.264), with WebM or PNG zip fallback.

> Video export uses WebCodecs and requires HTTPS (such as GitHub Pages) or `localhost`.

## Run Locally

Requires Node.js 20+.

```bash
npm ci --ignore-scripts
npm run serve       # dev server
npm run build-web   # production bundle -> dist/bundle.js
```

Open the app and click **Studio** in the title bar, select **File → MC Studio**, or append `?studio` to the URL.

## Docs

- [Technical Notes](MC_STUDIO.md) · [AI Builder](AI_BUILDER.md) · [AI Block Builder](AI_BLOCK_BUILDER.md) · [AI Skin Builder](AI_SKIN_BUILDER.md)

## Credits & License

Built on [Blockbench](https://github.com/JannisX11/blockbench) 5.2.4 by JannisX11 and contributors under **GPL-3.0-or-later** ([LICENSE.MD](LICENSE.MD)).  
Includes [Mediabunny](js/studio/vendor/mediabunny.LICENSE) (MPL-2.0) and Phosphor Icons (MIT).
