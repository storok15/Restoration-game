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

## Level 4: Rusty Toy Robot

A tin robot with four LEDs behind its chest door, all dead because their wires have snapped. It has no tires. After painting comes a **Solder** step on the circuit board: tap a broken wire to pull it out, drag a new one from pad to pad, then hold the soldering iron on each end and let go while the gauge is in the green. Hold too long and the joint burns off, which costs a little quality. The robot's lights come on when it is back together.

## Level 5: Rusty Toy Train

A steam engine with a boiler, cab, smokestack, cowcatcher, spoked wheels and side rods. Its headlight is dead, so the **Solder** step starts by tapping the burnt-out bulb to swap it, then replaces two snapped wires the same way as on the robot. After the rebuild comes a **Test run**: hold each of six joints to oil it until the wheels turn, tap the outlines to lay eight pieces of track, then hold the button to drive one lap.

## Player gallery

After a level, **Share** then **Post to gallery** puts the before and after pictures where other players can vote for them. The gallery opens from the start screen. Out of the box it is a demo on one device; `supabase/README.md` has the steps to put it online.

## Tech

- TypeScript + [Three.js](https://threejs.org) (WebGL), built with [Vite](https://vite.dev).
- The truck is modeled in Blender by a script, `blender/build_truck.py`, which exports `src/assets/truck.glb` (and a `.blend` you can open and tweak). To rebuild it: `blender -b -P blender/build_truck.py -- out` then copy `out/truck.glb` to `src/assets/`. Naming rules the game relies on are at the top of the script.
- Scrubbable parts (body shell, chassis frame, bumpers, rims) get a live texture from `src/surface3d.ts`: every texel knows its 3D position, so the scraper, sandblaster and airbrush work as 3D spheres with no UV seams, on both sides of each part. Rust and old paint patterns come from 3D noise.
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
| `blender/build_truck.py` | Builds the truck model in Blender |
| `src/three/wiring.ts`, `src/stages/solder.ts` | LEDs and wires on a circuit board, and the soldering step |
| `src/three/track.ts`, `src/stages/engine.ts` | Toy track and oil can, and the train's test run |
| `src/surface3d.ts` | Rust / old paint / new paint layers on a mesh, 3D brushes, progress |
| `src/truck.ts` | Loads the model; parts, wheels, tires, screws, screwdriver, dish |
| `src/three/` | Renderer and camera (`world.ts`), models, blast cabinet, paint booth and hanger (`chamber.ts`), particles, tweens |
| `src/stages/` | One class per step of the level |
| `src/game.ts` | Stage flow and HUD |
| `src/save.ts`, `src/stages/title.ts` | Start screen, coins, daily reward, shop |
| `src/gallery/`, `src/stages/gallery.ts` | Player gallery: online (Supabase) and demo versions, and its screen |
| `supabase/gallery.sql` | The gallery's database, rules and moderation |
