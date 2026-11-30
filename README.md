# SMART QUARRY MONITORING (MVP)

Platform for drone monitoring of open-pit quarries, direction 4 of the Uzinfocom drone program. It follows the final
storyboard `Карьеры_раскадрока_и_текст_аудио_Финал.docx` and its section 4 "where to show the platform".

| Storyboard insert | Screen in the MVP |
|---|---|
| 00:20-00:24 GIS map, site contour, survey route | Objects map → object К-07: approved contour, survey zone and route (L3 or H30T) |
| 00:35-00:42 survey card, point cloud | Drone surveys: flight (3D footage, chase / drone camera), transfer, processing steps, card with the LiDAR point cloud |
| 00:47-00:53 3D model rotation, layers | 3D model: textured model, point cloud, layers (contour, zone to check, equipment, events) |
| 00:53-01:00 two dates, cut/fill, volumes | 3D model "E1 \| E2" and "Cut / fill"; Volumes: table per zone vs plan and the period chart |
| 01:04-01:09 approved boundary vs actual contour | Map and Equipment page: approved contour, actual pit edge, zone to check (max deviation, area) |
| 01:09-01:15 AI boxes on trucks and excavators | Equipment: H30T survey frames with boxes and a summary (a snapshot, not GPS tracking) |
| 01:22-01:32 inspection zone, event card, H30T thermal frame | Safety and ecology: crack, rockfall, water, thermal anomaly of the conveyor drive; routing to the specialist |
| 01:35-01:50 main panel, map, journal, analytics | Main panel, objects map, journal and reports |
| 01:50-02:00 25 drones, 200 sites, 14 days | Programme figures on the main panel and the national map of 200 sites |

## Run

```bash
npm install
npm run dev        # http://localhost:5200
```

Demo accounts (one password for all): `admin123`: surveyor@quarry.demo (маркшейдер), safety@quarry.demo,
dispatcher@quarry.demo, manager@quarry.demo. **Demo mode** (~2 min) plays the storyboard; the caption shows the step and a live "Now:" line (flight progress, transfer, processing steps, routing); ↺ restores the seed.
UI languages: Russian, Uzbek, English.

## What is real and what is simulated

- **Quarry К-07**: a procedural open pit (8 benches of 14 m, haul ramp, dump, four stockpiles, crusher and conveyor)
  with two survey epochs E1 / E2. Between them the north-east wall was mined, the dump and stockpile S-3 grew,
  S-1 was shipped, a crest crack, rockfall on the ramp and more water in the sump appeared.
- **Volumes are computed**, not typed: the difference of the two surfaces on a 3 m grid per zone. The period plan
  values are test data. The deviation from the approved contour is also computed from the surfaces.
- **AI**: simulated. Equipment boxes come from projecting the machines of the model on survey frames; confidence is
  the demo model's output, not accuracy. It is a snapshot per frame, not GPS tracking.
- **Wording** (storyboard restrictions): the system records changes and routes them to specialists; it does not
  assess slope stability, replace geotechnical measurements or establish contamination. The 3D model is a survey
  product, not a digital twin and not a collapse forecast.
- **Drones**: DJI Matrice 400, Zenmuse L3 (LiDAR) and Zenmuse H30T (optics/thermal) on separate aircraft; flights
  are simulated under operator control with accelerated time.
- **Programme figures** (25 drones, 200 sites, every 14 days) are the storyboard's targets; the 200 sites are
  synthetic points, only К-07 is modelled.
- **Backend**: none; a client-side store (localStorage) plays the API.

## Structure

```
src/
  quarry/   model.ts (pit, piles, plant, machines, E1/E2), analysis.ts (volumes, edge, deviation),
            QuarryScene.tsx (3D model, point cloud, cut/fill, thermal, drone, detector), ortho.ts, frames.ts
  data/     objects.ts (programme sites), accounts.ts
  sim/      flight.ts (L3 grid, H30T route), useFeed.ts, Runner.tsx
  store/    app.ts (fleet, surveys, epoch, events, log)
  map/      QuarryMap.tsx
  pages/    Dashboard, MapPage, Surveys, Model, Volumes, Equipment, Safety, Journal, Login
  demo/     demo script and captions;  i18n/ ru, uz, en
```

## Tests and build

```bash
npm test           # volumes and deviation from the surfaces; survey → epoch → events; statuses
npm run build      # static site in dist/
```
