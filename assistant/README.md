# Flame assistant 3D model

`flame-assistant.glb` is a self-contained glTF 2.0 binary model based on the blue flame mascot reference. Import it into Blender with **File → Import → glTF 2.0** or load it with a glTF-compatible web viewer.

The body, eyes, curved book pages, covers, connected arms, and hands are separate named meshes. A smooth field integrates continuously tapering curved sweeps for the flames into the rounded body, avoiding the shoulders left by separate bulb-shaped lobes. The underside is curved. A subtle cotton normal texture adds soft surface detail without noisy fiber triangles. Short plush arms extend from inside the body to the palms. The book sits forward with a small air gap, its pages facing the character and its ivory outer cover with navy trim facing outward. The cotton PNG and PBR materials are embedded; no external textures are needed. The model is approximately 2.5 units tall, faces +Z, and uses Y up.

Includes a looping **Gentle idle** animation with floating motion and blinking. This is a procedural interpretation of the reference with a smooth plush surface; it is not an exact image reconstruction or a simulated hair groom. It does not have a skeletal rig or a 3D-print-ready watertight union.

Double-click `flame-assistant-preview.html` for a standalone offline preview. Alternatively run `node assistant/scripts/preview-assistant.mjs` from the project root and open `http://127.0.0.1:8767`. Drag to rotate and scroll to zoom. All viewer libraries are local, with the Three.js license in `vendor/LICENSE.txt`.

All assistant assets and tools are contained in this folder. Rebuild with `node assistant/scripts/create-assistant-model.mjs` from the project root, or `node scripts/create-assistant-model.mjs` from this folder. Validate with `node assistant/scripts/validate-assistant-model.mjs`. The scripts resolve files relative to their own location, so they work from any working directory within this project. Dependencies are supplied by the project's `node_modules`.

`ai-assistant-mascot.png` is the original generated mascot image; `reference.png` is the builder's reference copy. The GLB does not use an image cutout or billboard.
