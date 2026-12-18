# Restoration Game

A mobile game about restoring old, rusty things to like-new condition. Targets **Google Play** (Android) and the **App Store** (iOS).

## Level 1: Rusty Monster Truck

A toy monster truck found in a barn, shown in 3D on a garage workbench. The player:

1. **Takes it apart:** press and hold each screw to turn it out with a screwdriver. Each screw drops into a dish beside the truck. Spin the truck to reach the screws on the far side, then tap each part to lift it off.
2. **Removes the tires:** press and hold a tire to pry it off its rim with a tire lever.
3. **Strips the paint:** rub the body with a scraper until the old paint is gone.
4. **Sandblasts:** blast the body, chassis and rims down to bare metal.
5. **Paints:** pick a color and spray every part with an airbrush.
6. **Rebuilds:** push the clean tires back on, tap each glowing outline to put the part back, then screw the screws back in from the dish.

The reveal shows a before photo next to the restored truck on a turntable, with 1 to 3 stars based on how thorough each cleaning step was (each can be skipped at 85%). Drag on empty space at any time to turn the view.

## Tech

- TypeScript + [Three.js](https://threejs.org) (WebGL), built with [Vite](https://vite.dev). All models, textures and sounds are generated in code; there are no asset files.
- Each truck part is a 2D side profile extruded into 3D. The same profile defines a layered canvas texture (bare metal, rust, old paint, new paint) that the scraper, sandblaster and airbrush erase or paint in real time.
- Portrait HUD at a logical 720×1280, drawn on a 2D canvas over the 3D view.
- Planned: wrap with [Capacitor](https://capacitorjs.com) to ship native Android and iOS builds.

## Run it

```sh
npm install
npm run dev      # open the printed URL; on a phone, use the Network URL on the same Wi-Fi
npm run build    # type-check and build to dist/
```

## Code map

| File | What it does |
| --- | --- |
| `src/parts.ts` | 2D profiles and texture details for each part |
| `src/surface.ts` | Layered surface that tools erase or paint, plus coverage measurement |
| `src/textures.ts` | Procedural rust, old paint and metal textures |
| `src/truck.ts` | The 3D truck: part meshes, wheels, tires, screws, screwdriver, dish |
| `src/three/` | Renderer and camera (`world.ts`), models, particles, tweens |
| `src/stages/` | One class per step of the level |
| `src/game.ts` | Stage flow and HUD |
