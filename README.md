# Restoration Game

A mobile game about restoring old, rusty things to like-new condition. Targets **Google Play** (Android) and the **App Store** (iOS).

## Level 1: Rusty Monster Truck

A toy monster truck found in a barn. The player:

1. **Takes it apart:** press and hold each bolt to unscrew it, then drag the body and wheels into the parts tray.
2. **Strips the paint:** rub the body with a scraper until the old paint is gone.
3. **Sandblasts:** blast the body, chassis and wheel hubs down to bare metal.
4. **Paints:** pick a color and spray every part.
5. **Rebuilds:** drag the parts back on and tighten the new bolts.

The reveal screen shows a before/after photo and 1 to 3 stars based on how thoroughly each step was done (each step can be skipped at 85%).

## Tech

- TypeScript + HTML5 Canvas 2D, built with [Vite](https://vite.dev). No game engine and no image assets: all art and sound are generated in code.
- Portrait layout at a logical 720×1280, scaled to fit any phone screen.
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
| `src/parts.ts` | Shapes and line art for each truck part |
| `src/surface.ts` | Layered surface (metal, rust, old paint, new paint) that brushes erase or paint, plus coverage measurement |
| `src/textures.ts` | Procedural rust, old paint and metal textures |
| `src/rig.ts` | The assembled truck: part positions, dragging, bolts, parts tray |
| `src/stages/` | One class per level step |
| `src/game.ts` | Stage flow, header, shared scenery |
