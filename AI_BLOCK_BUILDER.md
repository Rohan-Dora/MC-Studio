# AI Block Builder

File menu > **AI Block Builder**.

- **Add block**: pick a ready preset (dirt, grass, ores, water, lava, lantern, torch and more). **All Game Blocks** adds every preset.
- **Copy AI Prompt**: give it to an AI with your idea, then paste the JSON back. The prompt documents patterns, shapes, pixel rows and per-pixel `code`.
- **Open in Editor**: opens the last block in the list as a Java Block project. Paint any pixel; animated textures play in the preview.
- **Export for Questara**: a zip of `.qasset` files under `app/src/main/assets/questara/`. Unzip it into the game project.

## Mobs and weapons

Build them with AI Builder or AI Item Builder (or by hand), then File > Export > **Export for Questara** and choose the type.
Copy the `.qasset` file to `app/src/main/assets/questara/`.
Mob bone groups named `leg`, `arm` or `wing` swing while walking. Other keyframe animations and mesh elements are not exported.
