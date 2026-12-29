# Visualization: buildings, compounds, units and 360° tours

Everything in this doc is **Planned**. Research done December 16, 2026; library versions are the npm "latest" on that date. Vendor claims are the vendors' own.

## Goal

Buyers should explore a project the way they would walk a real site, not scroll a price list:

1. **Compound fly-over:** the whole site (garden, studio blocks, villas, roads) from above. Buildings and villas are colored by how many units are free.
2. **Building view:** spin the building, tap a floor, see its units colored **available**, **reserved** or **sold**.
3. **Floor plan:** tap a unit for size, price, view and payment plan, with reserve and enquire actions.
4. **Inside the unit:** drop into a 360° tour of the rooms, moving room to room with hotspots.

Staff use the same views with more actions (reserve, block, change price). Every view reads one live inventory source, so a sale on one screen turns the unit red on every other screen.

## What the market leaders do

| Product | What it is | How it renders | Source |
| --- | --- | --- | --- |
| **Vinode** | Web 3D sales tool: aerial site view down to a unit's interior, filters by price, size, floor, rooms, orientation; per-unit PDF brochure; "Back Panel" CRM/CMS holds unit status and price | Pre-rendered and streamed, not computed on the phone. Vinode reports about 2 s load for its pre-rendered pages vs about 6 s for a WebGL build and about 12 s for in-browser Unity | [vinode.io](https://vinode.io/blog/what-is-interactive-3d-for-real-estate) |
| **Your Next Home** | 360° building model, unit overlays, live inventory, API and webhooks for CRMs; $400 per project per month, renders quoted separately | Pre-rendered stills: "Nothing is being calculated or rendered on the fly." About one frame every 2.5° (about 144 frames) for a smooth turn; can start with 3 to 4 facade renders. A second overlay layer rendered from the same 3D scene maps each unit to its windows | [features](https://www.yournexthome.app/features/360-building-model), [site](https://www.yournexthome.app/) |
| **SmartPixel** | "A.R.T." touchscreen showroom: full 3D building in its surroundings, views from each unit, finish options, sun angles; CRM link via Onyx | Real-time Unity engine, mainly on sales-office screens | [The Real Deal](https://therealdeal.com/sponsored/smart-pixel-x-onyx/immersive-3d-showroom-tech-meets-state-of-the-art-crm-with-tech-from-smartpixel-and-onyx), [Capterra](https://www.capterra.com/p/210770/SmartPixel/) |
| **3D Estate** | Rotating building model, filters, unit comparison, per-unit 3D, analytics on most-viewed units, two-way CRM sync | Not stated | [3destate.pl](https://3destate.pl/en/3d-real-estate) |
| **Maverick Frame apartment selector** | Hover a floor to see free units and starting price; clickable villa plots on the site plan; deep link per unit; finish options update the price; status synced from common CRMs "within minutes" | Units mapped onto building renders | [maverickframe.com](https://maverickframe.com/services/interactive-apartment-selector/) |
| **Spark** | New-development CRM with colored stacking plans and real-time inventory; its inventory API drives sales-center screens and even physical models lit green, yellow, red | CRM + API, any front end | [inventory](https://www.spark.re/product/inventory/), [API post](https://medium.com/spark-crm/interactive-sales-presentation-center-api-8cc3bc6eb7d5) |
| **Buildmedia Realspace** | Luxury sales suites on phone, tablet, PC or VR, exterior model linked to stock status | Unreal Engine | [Epic Games](https://www.unrealengine.com/spotlights/unreal-engine-s-real-time-tech-powers-the-sales-suites-of-the-future-for-luxury-real-estate) |
| **PropVR** | City-scale digital twins for discovering projects | CesiumJS + 3D Tiles (light mobile version), Cesium for Unreal (heavy version) | [Cesium blog](https://cesium.com/blog/2022/10/25/propvr-interactive-3d-discoverability-real-estate) |
| **SVG reference build** | Unit polygons drawn in SVG over a tower elevation image | Plain SVG; the author reports under 50 KB and interactive in under 1 s on 3G | [dev.to](https://dev.to/foudatech/interactive-floor-plans-for-real-estate-developers-why-static-pdfs-are-dead-5f2h) |

"3D Flat Finder", one of the names suggested during the call, could not be found as a product; it is likely a generic term for apartment selectors like the ones above.

### What makes these feel premium

- One continuous journey: aerial → building → floor → unit → interior.
- Live color-coded status everywhere, with filters that dim units that don't match.
- Instant response: a tap highlights the unit and opens its card without a loading spinner.
- A deep link and a downloadable PDF per unit, easy to share on Telegram.
- Views from the balcony, sun angles and nearby places.
- Finish options that change the price live.
- One inventory system feeding every screen, so sales staff trust what buyers see.

### The key lesson

The products that confirm how they render on phones (Vinode, Your Next Home) **pre-render** the heavy 3D and show images with a tappable overlay. Real-time engines (Unity, Unreal) are used for sales-office screens and premium suites. For Real Estate Sky's buyers, mostly on mid-range Android phones on mobile data, pre-rendered views should be the default, with real-time 3D as an extra for devices that can handle it.

## Who we're building for

- **Android** is 94.82% of mobile OS share in Ethiopia (StatCounter, September 2026). [Source](https://gs.statcounter.com/os-market-share/mobile/ethiopia)
- **Speeds vary a lot.** nPerf measured Safaricom Ethiopia at an average 9.51 Mbps (April 2025 to March 2026; Ethio telecom not included in that report). [Source](https://media.nperf.com/files/publications/ET/ET-Barometre-Mobile-connections-nPerf-2026_7926.pdf) SpeedOf.Me reports a 4 Mbps mobile median for H1 2026 from a small sample. [Source](https://speedof.me/internet-speed/ethiopia) Older Ookla figures (April 2023) put Ethio telecom's mobile median at 13.76 Mbps. [Source](https://addisfortune.news/safaricom-takes-lead-in-median-speed-performance-speed-test-report)
- **Design budget:** assume about 4 to 10 Mbps. At 5 Mbps, 1 MB takes about 1.6 s and 10 MB about 16 s. So the first useful view must be about 1 to 2 MB, and anything heavier loads only when the buyer asks for it.

## Recommended stack

| Need | Choice | Version (Dec 16, 2026) | License | Why | Alternative |
| --- | --- | --- | --- | --- | --- |
| Building spin and facade overlay | Pre-rendered frames + **inline SVG** overlay in a Vue component (no library) | n/a | n/a | Works on every phone; tiny JS; units are DOM nodes, so Vue binds status colors and events directly | Konva canvas if overlays grow past a few hundred shapes per frame |
| Floor plans | **Inline SVG** | n/a | n/a | Tens to a few hundred units per floor; accessible; crisp at any zoom | Konva |
| Admin tool to draw unit polygons | **vue-konva** on **Konva** | 4.0.1 / 10.14.0 | MIT | Drag, transform and snap tools for editing; canvas speed for many handles | Plain SVG editor |
| Real-time 3D (compound and building) | **TresJS** (`@tresjs/core` + `@tresjs/cientos`) on **three.js** | 5.12.0 / 5.13.0 / three 0.187.0 | MIT | Vue components for three.js, so 3D scenes fit the same Vue/Pinia app; Nuxt support if public pages move to SSR | Plain three.js (more control); Babylon.js 9.40.0 (Apache-2.0, heavier, full engine) |
| Single model viewer (one villa or unit type) | **@google/model-viewer** | 4.4.0 | Apache-2.0 | Poster image, progressive loading, on-demand Draco/KTX2 decoders, AR on phones, no scene code | TresJS |
| 360° tours | **Photo Sphere Viewer** with Virtual Tour, Markers, Gyroscope, Plan plugins and the equirectangular tiles adapter | 5.15.1 | MIT | Room-to-room links, hotspots and polygons, tiles load a blurred preview first then tiles of up to 1024 px | Pannellum 2.5.7 (21 kB gzipped, but says mobile is "not officially supported"). Avoid Marzipano: archived April 2026 |
| Compound on a real map | **MapLibre GL JS** | 6.22.0 | BSD-3-Clause | Free and open source; extruded footprints and markers over map tiles | Mapbox GL (proprietary since v2, paid per load); Cesium (only for city scale) |
| 3D asset optimization | **glTF Transform** CLI, Meshopt or Draco, KTX2 (Basis) textures | 4.5.1 | MIT | One command pipeline: simplify, dedupe, compress geometry and textures | gltfpack (meshoptimizer) |
| Device check | **@pmndrs/detect-gpu** | 6.x | MIT | Returns a GPU tier to choose 2D or 3D | Simple WebGL capability test |
| Photoreal scans (later, experimental) | **Spark** Gaussian splat renderer for three.js | 2.4.0 | MIT | Streams a coarse version first; its docs budget about 1 to 2 million splats on Android phones | Skip until the core views ship |

Sources: [vue-konva](https://www.github.com/konvajs/vue-konva), [Konva Vue docs](https://konvajs.org/docs/vue), [TresJS](https://github.com/Tresjs/tres), [three.js](https://github.com/mrdoob/three.js), [Babylon.js](https://github.com/BabylonJS/Babylon.js), [model-viewer loading](https://modelviewer.dev/examples/loading/), [Photo Sphere Viewer](https://github.com/mistic100/Photo-Sphere-Viewer), [PSV tiles adapter](https://photo-sphere-viewer.js.org/guide/adapters/equirectangular-tiles.html), [Pannellum](https://pannellum.org/documentation/overview/), [Marzipano](https://github.com/google/marzipano), [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js), [Mapbox license change](https://www.geoapify.com/mapbox-gl-new-license-and-6-free-alternatives), [glTF Transform CLI](https://gltf-transform.dev/cli), [detect-gpu](https://cdn.jsdelivr.net/npm/@pmndrs/detect-gpu@6.0.15/README.md), [Spark](https://github.com/sparkjsdev/spark), [Spark performance](https://sparkjs.dev/docs/performance/).

Bundle sizes were not measured during research. Load every 3D and tour library with a dynamic `import()` only on the route that needs it, so the main app stays light.

## How each feature works

### 1. Compound and building spin (default view)

**What the buyer sees.** A high-quality render of the compound or building. Dragging turns it; tapping a building or a floor highlights it with a count of free units and a starting price; tapping again goes one level deeper.

**How it's built.**

- A 3D artist renders a turntable of N frames from the project's 3D model (Blender, 3ds Max, Lumion or similar). Start with 4 to 8 frames (one per side and corner) and add up to 72 or more later for a smooth turn. Your Next Home uses about 144 for a full smooth turn and starts with 3 to 4. Real Estate Sky's data model handles any count.
- For each frame, the artist (or the admin tool, see below) produces the outline of each building, floor or unit **in that frame's pixel space**. These are stored as SVG polygons.
- The viewer shows `<img>` for the current frame and an `<svg viewBox="0 0 W H">` on top with one `<polygon>` per selectable thing, filled by status color with transparency.
- Images are WebP or AVIF at 3 widths (for example 720, 1280, 1920 px), chosen with `srcset`. Neighboring frames preload; the rest load as the buyer turns.

**Why this is the default.** It looks as good as the render (no phone GPU limits), it works on any device with a browser, and the first view is one image plus a few KB of SVG.

### 2. Floor plans

- One floor plan image (or a clean SVG drawn from the architect's CAD export) per floor or per repeated floor layout.
- Unit outlines are SVG polygons in the plan's own coordinate system, colored by status.
- Tap a unit: a bottom sheet with code, type, size, view, price, payment plan, photos and actions (enquire, reserve for staff, open tour).
- Filters (bedrooms, price range, view) dim units that don't match.
- For repeated floors, map the layout once and reuse it: units are matched by their position code (for example `04` on every floor), so mapping a 20-floor tower is not 20 times the work.

### 3. Real-time 3D (extra, capable devices only)

**What the buyer sees.** A 3D model of the compound or building they can orbit, zoom and tap. Unit meshes or floor slabs light up by status. "Fly to" moves the camera smoothly from the compound down to a building.

**How it's built.**

- TresJS scene in a lazy-loaded route. The model is one glTF/GLB per project (or one per building for big sites), with each selectable mesh named by a stable ID (for example `unit:B-0704`, `building:B`, `villa:V-12`).
- On load, the app walks the scene and matches mesh names to inventory IDs, then sets each mesh's material color from status. Raycasting on tap returns the mesh name, which maps to the unit.
- Lighting is baked into textures in the 3D tool (no real-time shadows on phones; at most one if any).
- Camera transitions use preset camera positions stored per building ("bookmarks").

**When it's shown.** Only if detect-gpu reports tier 2 or 3, the browser hasn't asked for reduced data (`Save-Data` header or `navigator.connection.saveData`), and the buyer taps "Explore in 3D". Everyone else stays on the pre-rendered spin, which carries the same information.

### 4. 360° unit tours

- Panoramas are equirectangular images (2:1) from a consumer 360 camera or rendered from the 3D model for unbuilt units.
- Each **unit type** has a tour (units of the same type share it), with optional per-unit overrides for special units.
- Photo Sphere Viewer with:
  - **Virtual Tour** plugin: nodes are rooms; links are doors.
  - **Markers** plugin: hotspots for "go to bedroom", info pins on finishes.
  - **Plan** plugin: a small floor plan showing where you are.
  - **Gyroscope** plugin: look around by moving the phone.
  - **Equirectangular tiles adapter:** a small blurred preview loads first, then tiles at the zoom level shown, so the room appears in about a second even on slow data.
- A Matterport or other external tour link can be embedded instead (`tour_url` on the unit type), as the product doc allows. **Open:** own viewer vs embed is open question 11.

### 5. Compound on a map

- MapLibre GL shows the project's location with nearby places (schools, hospitals, roads) and, for compounds, building footprints extruded to height and colored by availability.
- Footprints are GeoJSON polygons drawn once in the admin tool over a satellite or site-plan image.
- This is the entry point for public pages and "find projects near me"; the pre-rendered spin is one tap away.

### 6. Fun extras (later)

- Day and night or sun-angle versions of the spin (render the frames twice).
- View from the balcony per floor band: a photo from a drone at that height.
- Finish switching inside a tour: alternative panoramas per finish level, with the price change shown.
- Gaussian-splat scans of a finished show apartment with Spark, as a "walk through the real show flat" feature.

## Live availability in every view

```mermaid
sequenceDiagram
  participant Agent as Agent app
  participant API as NestJS API
  participant DB as PostgreSQL
  participant Cache as Redis
  participant Buyer as Buyer's view

  Buyer->>API: GET /projects/:id/inventory
  API->>Cache: read inventory:{projectId}
  Cache-->>API: payload + version
  API-->>Buyer: statuses (colors every view)
  Agent->>API: POST /units/:id/reservations
  API->>DB: lock unit, insert reservation, set status
  API->>Cache: delete inventory:{projectId}, bump version
  API-->>Buyer: SSE "inventory.changed" {unitId, status, version}
  Buyer->>Buyer: recolor that unit
```

- **One source of truth:** `units.status` in PostgreSQL, changed only by the sales and reservation services inside a transaction (see [data model](data-model.md#constraints-and-integrity-rules-planned)).
- **One read endpoint:** `GET /projects/:id/inventory` returns statuses and prices only (no geometry), a few KB per project, cached in Redis and tagged with a `version`.
- **Live updates:** a Server-Sent Events stream `GET /projects/:id/inventory/stream` pushes `{ unitId, status, price, version }` when anything changes. SSE works over plain HTTP, reconnects on its own and is light on phones. If the stream drops, the client refetches when the version it holds is older than the server's.
- **Geometry is separate:** polygons, frames, model files and tour scenes change rarely, so they are served from the CDN with long cache lifetimes and a content hash in the URL. A status change never invalidates them.
- **Public pages** see only `available` vs `not available`, never who reserved or the customer.

## Data model additions

These extend the planned entities in [data model](data-model.md).

| Entity | Key fields | Purpose |
| --- | --- | --- |
| **Scene** | `company_id`, `project_id`, `kind` (`compound_spin`, `building_spin`, `floor_plan`, `model_3d`, `site_map`), `owner_type` (`project`, `building`, `floor`), `owner_id`, `width`, `height`, `frame_count`, `status` (`draft`, `published`), `version` | One visual of something, such as "Block B spin" or "Floor 7 plan" |
| **SceneFrame** | `scene_id`, `index`, `angle_deg`, `media_id` (the image), `is_default` | Each image in a spin; a floor plan has one frame |
| **SceneRegion** | `scene_frame_id`, `target_type` (`building`, `floor`, `unit`, `villa`, `amenity`), `target_id`, `polygon` jsonb (`[[x,y], …]` in frame pixels), `label_anchor` jsonb | A tappable outline in one frame |
| **ModelAsset** | `company_id`, `project_id`, `scene_id`, `media_id` (GLB), `lod_media_ids` jsonb, `size_bytes`, `triangle_count`, `mesh_map` jsonb (`meshName → {targetType, targetId}`), `camera_bookmarks` jsonb | A real-time 3D model and how its meshes map to units |
| **Tour** | `company_id`, `unit_type_id` or `unit_id`, `start_node_id`, `plan_media_id`, `external_url` | A 360° tour for a unit type or a special unit |
| **TourNode** | `tour_id`, `name` (jsonb am/en), `panorama_media_id`, `tiles_base_key`, `default_yaw`, `default_pitch`, `plan_x`, `plan_y` | One room |
| **TourLink** | `from_node_id`, `to_node_id`, `yaw`, `pitch` | A door between rooms |
| **TourHotspot** | `tour_node_id`, `kind` (`info`, `finish`, `link`), `yaw`, `pitch`, `content` jsonb | Pins inside a room |
| **SiteFeature** | `company_id`, `project_id`, `kind` (`building_footprint`, `villa_plot`, `garden`, `road`, `amenity`), `target_id`, `geometry` (PostGIS or GeoJSON jsonb), `height_m` | Shapes on the real map |

Notes:

- `Unit.plan_shape` in the base data model becomes a `SceneRegion` on the floor plan scene, so one unit can have outlines in many frames and plans.
- Repeated floors: a `floor_plan` scene can be owned by a **layout** shared by several floors; regions target a position code, resolved to the real unit per floor.
- PostGIS is only needed if map queries get spatial ("projects within 5 km"). Start with GeoJSON in jsonb.
- All media goes through the existing `MediaAsset` table and pipeline.

## Asset pipeline and storage

| Asset | Source | Processing (worker job) | Stored as | Target size |
| --- | --- | --- | --- | --- |
| Spin frames | Renders from the 3D artist | Resize to 720/1280/1920 px; WebP (and AVIF where supported); strip metadata | `companies/{id}/scenes/{sceneId}/frames/{index}-{width}.webp` | about 80 to 200 KB per frame at 1280 px |
| Floor plans | CAD export (SVG or PDF) or image | Clean SVG kept as SVG; images to WebP | `…/floorplans/` | under 300 KB |
| Panoramas | 360 camera or renders, 2:1 equirectangular | Make a blurred 512 px preview and a tile pyramid (tiles up to 1024 px) for the PSV tiles adapter | `…/tours/{tourId}/{nodeId}/preview.webp`, `…/tiles/{level}/{col}_{row}.webp` | preview under 50 KB |
| 3D models | GLB from Blender or similar | `gltf-transform inspect`, then `optimize` with Meshopt or Draco, KTX2 textures (ETC1S for color, UASTC for normal maps), resize textures to 2048 max, produce 2 to 3 levels of detail | `…/models/{assetId}/{lod}.glb` | first view under 2 MB, full model under 10 MB |
| Site map shapes | Drawn in the admin tool | none | database (GeoJSON) | KB |

Example optimize command:

```bash
gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2
```

Rules and why:

- **Budgets from Google's glTF guidelines for Scene Viewer:** about 10 MB per model (warning above 10 MB, error above 15 MB), at most 100k triangles with 30k to 50k ideal, textures at most 2048×2048, at most 10 materials. [Source](https://developers.google.com/ar/develop/java/scene-viewer) Real Estate Sky applies these to each separately loaded model.
- **Compressed textures matter more than file size:** on the GPU a texture costs width × height × 4 × 1.333 bytes, so one 4096² image takes about 90 MB of memory however small the file. KTX2/Basis cuts GPU memory and upload time by 4 to 8×. [Source](https://www.donmccurdy.com/2024/02/11/web-texture-formats/) KTX 2.0 is a Khronos standard whose textures transcode on the device to whatever the GPU supports. [Source](https://www.khronos.org/news/press/khronos-ktx-2-0-textures-enable-compact-visually-rich-gltf-3d-assets)
- **Draco is not free:** model-viewer notes its decoder is over 100 KB, so it only pays off when it saves more than that. Meshopt has a smaller decoder. [Source](https://modelviewer.dev/examples/loading/)
- **Hashed file names** so the CDN can cache everything for a year; a new upload gets a new name.
- **Published visual assets are public** behind the CDN. Nothing with customer data is ever part of a visual asset.

## Performance on mid-range Android and slow connections

| Rule | Target |
| --- | --- |
| First view of a project (one spin frame + overlay + inventory JSON) | about 1 to 2 MB, visible in about 2 to 3 s at 5 Mbps |
| Main app JS before any 3D or tour library | small; 3D and tour libraries only via dynamic `import()` on their routes |
| Spin frames | preload neighbors only; lazy-load the rest while turning |
| 360° tours | blurred preview first, tiles on demand |
| 3D models | poster image first, then lowest level of detail, then higher levels as the buyer zooms |
| Device pixel ratio in WebGL | cap at `Math.min(devicePixelRatio, 2)` |
| Lighting | baked into textures; at most one real-time shadow |
| Draw calls and triangles in a real-time scene | stay well under about 1,000 draw calls and 2 million triangles (community guidance); merge static meshes |
| Data saver | respect `Save-Data`; skip 3D and high-resolution tiles; show a "load HD" button |
| Offline and repeat visits | service worker caches the app shell and viewed frames, so a buyer showing a unit to family later loads it instantly |

Three.js community guidance on mobile (draw calls, triangles, pixel ratio, baked lighting) is from the [three.js forum](https://discourse.threejs.org/t/what-are-your-best-practices-for-keeping-three-js-scenes-performant-on-mobile-devices/95775), not official docs. Progressive mesh and texture levels of detail for three.js are available from Needle's [gltf-progressive](https://engine.needle.tools/docs/gltf-progressive/) (license not checked yet).

**Choosing 2D or 3D on the device:**

| detect-gpu tier | Meaning | Real Estate Sky shows |
| --- | --- | --- |
| 0 | No WebGL, blocklisted GPU or under 15 fps | Pre-rendered spin and SVG plans only |
| 1 | 15 fps or more | Pre-rendered spin and SVG plans; 360° tours |
| 2 to 3 | 30 fps or more | Everything, with an "Explore in 3D" button |

Tier definitions from the [detect-gpu README](https://cdn.jsdelivr.net/npm/@pmndrs/detect-gpu@6.0.15/README.md). Its benchmark data source stopped updating in December 2025, so newer phones may get a lower tier than they deserve; allow buyers to try 3D anyway. The tier-to-view mapping is Real Estate Sky's own choice.

**Test devices:** keep two or three mid-range Android phones (and Chrome DevTools throttling at "Slow 4G") in the release checklist for every visual feature.

## Admin tooling for companies

Companies must be able to set up visuals without a developer. A **Visual editor** in the staff app (company admin only):

1. **Upload:** drop spin frames, floor plans, panoramas or a GLB. The pipeline processes them and shows progress.
2. **Map units on renders and plans** (vue-konva):
   - Draw polygons over the image with click-to-add points, drag handles, snap to edges and undo.
   - Pick the target (building, floor, unit, villa) from a searchable list, or type a unit code.
   - **Copy to next frame:** when the building turns a little, copy all outlines to the next frame and nudge them, instead of redrawing.
   - **Repeat floor:** map one typical floor layout and apply it to floors 3 to 18 by position code.
   - Coverage check: lists units that have no outline yet in any published scene.
3. **Map meshes on 3D models:** list the mesh names in the GLB, auto-match by naming convention (`unit:B-0704`), and let the admin fix the rest from a dropdown. Save camera bookmarks by moving the camera and pressing "Save view".
4. **Build tours:** add rooms (one panorama each), click in the panorama to place a door to another room, set the starting view, place each room on the small plan.
5. **Draw site shapes:** draw footprints and plots on a satellite map (MapLibre with a drawing plugin).
6. **Preview and publish:** see exactly what buyers will see, on a phone-sized frame, then publish. Publishing bumps the scene `version` so caches refresh.

A good shortcut for companies with a 3D artist: ask the artist to export an **ID pass** (a flat-color render where each unit has a unique color) with every frame. The editor can then trace outlines automatically by color, which is how studios produce overlay layers from the same 3D scene (the approach Your Next Home describes).

## API additions

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/projects/:id/scenes` | staff, public (published) | list of scenes with frame URLs |
| GET | `/scenes/:id` | staff, public (published) | frames, regions, mesh map, bookmarks |
| POST, PATCH | `/projects/:id/scenes`, `/scenes/:id` | CA | create and edit |
| PUT | `/scene-frames/:id/regions` | CA | replace all regions in a frame (from the editor) |
| POST | `/scenes/:id/copy-regions` | CA | copy regions from one frame to another |
| POST | `/scenes/:id/publish` | CA | bump version |
| GET | `/projects/:id/inventory/stream` | staff, public | SSE of status changes |
| GET, POST, PATCH | `/tours`, `/tours/:id`, `/tours/:id/nodes`, `/tour-nodes/:id/links`, `/tour-nodes/:id/hotspots` | CA (write), public (read published) | tour builder |
| GET, PUT | `/projects/:id/site-features` | CA (write), public (read) | GeoJSON for the map |
| GET | `/public/:companySlug/units/:code` | public | deep link to one unit: card, tour, PDF link |

## Phased plan

| Phase | Build | Why first |
| --- | --- | --- |
| **1 (MVP)** | Inventory endpoint + SSE live updates; SVG floor plans with status colors; building spin with as few as 4 frames and SVG overlays; admin polygon editor (draw, copy to next frame, repeat floor); unit card with deep link | Gives the "see the building, tap the unit" experience on every phone, and the editor lets pilot companies set it up themselves |
| **2** | 360° tours with Photo Sphere Viewer (tiles, virtual tour, markers, gyroscope); tour builder; project map with MapLibre; per-unit PDF brochure; service worker caching | Tours are the next most asked-for visual and work well on phones with tiles |
| **3** | Real-time 3D compound and building in TresJS behind detect-gpu; glTF pipeline with KTX2 and levels of detail; camera fly-to from compound to building to unit, then into the tour; model-viewer for single villas | The "wow" fly-over, offered to capable devices without hurting the others |
| **4** | Day and night spins, balcony views, finish switching with live price, Gaussian-splat show flat scans (Spark), AR view of a villa on the plot (model-viewer AR) | Premium extras once the core is solid |

Each phase ships on the pre-rendered path first; 3D never becomes a requirement to buy.

## Open questions

- **Visual depth in the MVP** (open question 4): this doc proposes pre-rendered spins and SVG plans first and real-time 3D in phase 3. Confirm or change.
- **Own 360° viewer vs embedding tours made elsewhere** (open question 11): this doc proposes Photo Sphere Viewer as the own viewer, with external links allowed.
- **Who makes the renders:** does each company bring renders from their architect, or does Real Estate Sky offer a rendering service? This changes onboarding cost and whether ID passes can be required. **Open.**
- **Map tiles provider** for MapLibre (self-hosted or a hosted tile service) and whether satellite imagery is needed. **Open.**
