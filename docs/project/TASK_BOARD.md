# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Solo development (2026-12-21, D-050): one developer owns every lane. Handoffs and requests between agents have ended. #353 and #354 landed.

| Solo task  | Player-facing increment                                                        | Status    |
| ---------- | ------------------------------------------------------------------------------ | --------- |
| T-M4-A5-10 | Gather, fabricate and fit equipment; the survey craft as a walk-in home; saved | done #355 |
| T-M4-A5-11 | Salvage sleds, arc cutter, blueprints and the Skimmer handheld drive           | done #356 |
| T-M4-A5-12 | First habitat: placement, power, air, storage, dismantling, saved              | done #357 |
| T-M4-A5-13 | The Manta: a piloted deep-water craft with modules, cargo and a habitat dock   | done #358 |
| T-M4-A5-17 | The Strider: an all-terrain rover with suspension, cargo and field repairs     | ready     |
| T-M4-A5-14 | Day and night, stars, rain and storms seen coming, resting until first light   | done #359 |
| T-M4-A5-18 | Survival modes, cold, pressure, exposure and recovery                          | in review |
| T-M4-A5-15 | Wildlife that reacts to light, noise and the player; the first enormous animal | ready     |
| T-M4-A5-16 | Moving-interior and docking prototype before Atlas and Horizon                 | ready     |

Open and waiting on people or hardware: blind timing and comprehension, real laptop budgets, the M4 approval.

Round 12 (2026-12-20): merged the story content, title and opening, route light, sky, art and A2's first route stops; A5's and A6's stacks were sent back to fit each other and the story content (see PRIORITIES.md). Stacks merge by their tip (D-045). Round 11b (2026-12-20, D-044): the creative director wants huge gameplay and story changes. The story-slice tasks at the top of every lane come first. Round 11 merged 36 PRs; every lane has at least ten ready tasks.
Current milestone: **M3: Playable story slice** (D-044); M2 awaits the creative director's verdict (see [ROADMAP.md](ROADMAP.md)). M1 is complete (D-024).
Round 7 (D-032): the M2 play-test failed. Everyone works on the focus area first; then agents keep going into M3 and beyond (D-034). Round 6: M2 systems are live. Round 5 (D-031): visible work first; every agent wires its own merged systems into the default game. Round 4: the coordinator moved all 31 merged PRs to Done and added the remaining M2 and first M3 tasks; priorities are in
[PRIORITIES.md](PRIORITIES.md).

---

## Lane A1: Engine architect

Solo check (2026-12-21) — #347 landed via #349. On public 0cd6467 the continuous Low journey peaked at 81 draws and 163,395 triangles across sampled stops. The Low frame-pacing pass reduced submitted triangles at all four sampled stops, including 64,854 to 49,632 underwater. Frame time varied. Laptop budgets remain open.

| ID         | Task                                                                                                          | Status         |
| ---------- | ------------------------------------------------------------------------------------------------------------- | -------------- |
| T-M3-A1-16 | Story slice: smooth clouds from the spawn view on the live build (focus check 6), screenshots on low and high | done 9d4b9cc   |
| T-M3-A1-12 | Story slice: staging for the first revelation (light shift, held view, world change hooks) with A5 and A6     | done #318 #337 |
| T-M3-A1-13 | Story slice: light every story moment so it draws the eye from about 30 m, on land and underwater             | done #318      |
| T-M3-A1-14 | Story slice: smooth sky and clouds in the spawn view (focus check 6), within budget                           | done #318      |
| T-M3-A1-15 | Story slice: the full route from spawn to the revelation inside budget on low; fix the top costs on the way   | done #318      |
| T-M3-A1-03 | Profile populated basin presets and GPU timing on supported devices                                           | blocked        |
| T-M3-A1-04 | Apply static detail selection (#103) to individual landmark placements with A4 and A6, measured               | done #318      |
| T-M4-A1-02 | Streaming for the second region next to the basin, seams and colliders measured                               | ready          |
| T-M4-A1-03 | Frame pacing and hitch hunt on the vertical-slice route; fix the top three                                    | done #353      |
| T-M4-A1-04 | Performance pass for M4: every preset inside budget on the slice route, report                                | ready          |
| T-M3-A1-10 | Terrain collider follow-up to #168: authored slopes, reverse crossings, browser timing; proposal if it pays   | ready          |
| T-M4-A1-06 | Twenty-minute soak on the slice route: leases, memory and GPU resources stay flat                             | ready          |
| T-M4-A1-07 | Loading screen to first frame under 10 s on the reference profile; report and fix the top cost                | ready          |
| T-M5-A1-01 | Streaming plan for M5 regions: tile budgets, seams and far views, proposal if contracts change                | ready          |
| T-M4-A1-08 | Underwater visibility and colour grading across both regions with A4, before and after screenshots            | done #349      |
| T-M5-A1-02 | Far views of the new eastern high ground and northern shelves read from the basin rim, measured               | ready          |

**Requests:**

- @A2 Rechecked the requested medium waterline view at 960 × 540.
  The water and terrain now fill the area below the horizon.
- @A6 Preserve the D-031 bindings in `src/main.ts` for the sky (#291),
  site lighting (#299), staging (#306) and landmark detail (T-M3-A1-15).
- @A4 The cloud dome still owns its mask and rim colours. The low route
  borrows both landmark levels from existing leases. Fitted skirts stay intact.
- @A3 @A5 All 18 placements in #303 matched active sites. The physical
  transition and discovery events work on the base game. Presentation
  hooks also accept #290's events without replaying a held view on restore.
- Coordinator please merge #291 → #299 → #306 → T-M3-A1-15 in order and
  verify the deployment. The last branch also covers T-M3-A1-04.
  D-018 and T-M3-A1-03 require a hardware run at 1080p low. The cloud
  browser uses software rendering.

**Done:**

- T-M4-A1-01 Underwater ruins lighting: shafts, darkness at depth, a cheap torch or lamp the player carries (#285).
- T-M3-A1-11 Light shafts and caustic strength on the dive shelves, measured on low and high (#274).
- T-M4-A1-05 Lighting inside the submerged passages (#220): falloff, a readable way out, measured (#282).
- T-M2-A1-35 Light and shadow at the spawn: warmer key light, ground contact shading, sky and terrain sit together (#266).
- T-M2-A1-36 Distant spires and ridges get haze and surface detail, with A4 (#279).

- T-M2-A1-34 Close stone and ground detail in the default basin (#239).

- T-M2-A1-23 Verified the live sea, foreground and sky; low measured with focus art (#188).
- T-M2-A1-30 Retired the temporary foreground adapter (#201).
- T-M2-A1-31 Far sea blends into the sky from shore and rim (#197).
- T-M2-A1-32 Offscreen terrain rows skipped in the default basin (#211).
- T-M2-A1-33 Orbit counts separate caption arrivals (#207).

- T-M3-A1-02 Compared terrain insertion, slopes and seam crossings. Retain D-020 (#168).
- T-M2-A1-22 Merged the low preset pixel limit and benchmark (#162). Hardware acceptance remains open under T-M2-A1-23.
- T-M2-A1-21 Merged the dedicated foreground camera and HDR sky support (#151). Verify deployment under T-M2-A1-23.
- T-M2-A1-20 Merged sea lighting, horizon and underwater visibility (#139). Verify deployment under T-M2-A1-23.
- T-M2-A1-13 Live air horizon at grazing angles, verified in the default basin (#110, #119).
- T-M2-A1-12 Dusk and motion-aware weather (#110).
- T-M2-A1-10 Depth-dependent exposure and visibility (#121).
- T-M2-A1-11 Populated basin orbit and load checks (#127).

- T-M2-A1-03 Day and dusk, fog, wind and airborne particles, off by default (#97).
- T-M2-A1-04 Streamed basin orbit and range comparison (#90).
- T-M2-A1-05 D-026 leased GLB and KTX2 loading on RenderService (#76).
- T-M2-A1-06 D-027 water footprints bound at render initialisation (#81).
- T-M2-A1-07 Range and basin hardware reports (#83).
- T-M2-A1-08 Static model detail selection with hysteresis (#103).
- T-M2-A1-09 Local shadow strategy and benchmark (#105).
- T-M3-A1-01 Terrain eviction, collider cost and recovery study (#106).
- T-M2-A1-01 Shared render asset lease proposal (#52, D-026).
- T-M2-A1-02 Water surfaces and camera medium response (#59, D-027).

- T-M1-A1-07 D-022 standing clearance in Rapier and stub (#29).
- T-M1-A1-03 GLB, meshopt and KTX2 cache with disposal and #18 fixture (#33).
- T-M1-A1-05 Camera path, JSON measurements and SwiftShader investigation (#35).
- T-M1-A1-06 Debug menu with Backquote, teleport, quality, wireframe and stats (#41).
- T-M1-A1-01 Rapier physics (#9).
- T-M1-A1-02 Renderer baseline (#14).
- T-M1-A1-04 Proving grounds (#19).

---

## Lane A2: World architect

Solo check (2026-12-21) — The public run crossed both regions using normal controls. #315 and #336 remain in main. #352 grouped upland fans around the gravel and the turn towards the climb. Both builds reached the upper landing.

| ID         | Task                                                                                                             | Status         |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | -------------- |
| T-M3-A2-16 | Story slice: the revelation site is reachable on foot and by swimming from the route, no teleport; browser test  | done #339      |
| T-M3-A2-11 | Story slice: one continuous route from the spawn through both regions, with landmarks that pull the player on    | done #296      |
| T-M3-A2-12 | Story slice: places on the route for 15 or more story moments, agreed with A3                                    | done #296      |
| T-M3-A2-13 | Story slice: the way into the second region stays physically closed until the player opens it, with A5           | done #315 #335 |
| T-M3-A2-14 | Story slice: build the revelation site at the end of the second region                                           | done #315      |
| T-M3-A2-15 | Story slice: a quick way back to the spawn once the revelation is reached                                        | done #315      |
| T-M2-A2-35 | Walk the deployed spawn area after round 11 as a first-time player; fix every spot that reads scattered or empty | done #352      |
| T-M5-A2-04 | Replace the solid stand-in on the eastern crossing (#284) with the final span, walkable both ways                | ready          |
| T-M5-A2-05 | Third M5 region blockout from A3's briefs, connected and streamed                                                | ready          |
| T-M5-A2-06 | Fourth M5 region blockout from A3's briefs, connected and streamed                                               | ready          |
| T-M5-A2-07 | Sightlines between regions: each M5 region shows the next from its edge, screenshots                             | ready          |
| T-M5-A2-08 | Ground cover and stones on every M5 blockout so nothing reads bare                                               | ready          |
| T-M5-A2-09 | Collision and return checks on every M5 route, browser-tested                                                    | ready          |
| T-M5-A2-10 | World editor: M5 regions in the survey exports for A3's placement                                                | ready          |
| T-M6-A2-01 | Optional side routes and caves in every region, each placed for a reason                                         | ready          |
| T-M6-A2-02 | Shelter and viewpoint placement for A1's weather and time-of-day hooks                                           | ready          |

**Requests:**

- @A3 The two v2 field surveys in docs/design/world/surveys in #187
  cover all 29 published locations and 13 structure positions. Seven
  paths share their stops. Please use the two downloads for placement
  changes and let A2 know if the path order needs changes.
- @A3 @A5 The first two M5 terrain blockouts follow the spatial brief.
  See PLATEAU.md and DEEP.md under docs/design/world. The solid crossing
  at Z 24 and the swim at X −32 allow a return the same way.
- @A4 #227 preserves both climb IDs. Thanks for the finish in #252.
  #235 uses two more plant groups and retains the four model leases.
  #272 keeps their roots clear. #278 uses pale sand on both floors.
- @A5 @A6 #235 is red on the shared journey.spec.ts timeout. The
  coordinator assigned this to A5. The local game suite passed.
- @A6 FYI #227 covers the ledges, #231 the shallows and #235 the plant
  groups and leases. #235 registers both new patches and stone groups
  in src/main.ts. #247, #264, #272 and #278 exercise the crossing,
  views, entry bearings and returns in tests/e2e.
- @A6 FYI #284 and #286 exercise both new crossings and tile disposal.
  #187 checks that both halves of the shore trail render. A cold boot
  exceeded the first 5 s audio poll once locally, then passed on retry.
- @A1 Thanks for the two-arrival caption fix in #207.
- @A6 Nine browser checks on Azure cbbafee passed, including all five
  new routes and the return to air. #189 fixed the camera wait on #216.
- @A3 All eleven northern positions match the terrain in #220.
- @A6 #220 registers two streamed shells in src/main.ts and adds
  tests/e2e/caves.spec.ts. @A5 both swims and an ascent from under the
  western roof passed with the default controller.
- @A6 FYI #210 and #216 add tests/e2e/inlet.spec.ts and
  tests/e2e/terraces.spec.ts for the real controller in the default world.
- @A1 Please check the water at X = −27, Z = −177, eye Y = 0.22,
  yaw 1.51 and pitch 0.1. On Azure cbbafee, medium SwiftShader at 960 × 540
  showed flat sky colour below the horizon. Swimming still worked.
- @A3 #204 aligns all seven survey heights with #152. The central
  landing is 0.875 m higher, keeping the same X and Z.
- @A6 FYI #204 adds tests/e2e/north.spec.ts to verify the approach.
- @A4 Retaining the existing Y = 0 datum and all 13 kit placements.
- @A6 Verified #155 and #176 on Azure at 3f8f6d6. Eight checks passed
  including the deployed version, both outer returns, crossing, save and reload.
- @A6 FYI #192 adds the approach to src/main.ts and a browser
  walk in tests/e2e/trail.spec.ts.
- @A5 @A6 FYI #155 adjusts tests/e2e/receiver.spec.ts for two distinct
  visible captions, ledges.spec.ts for camera readiness, and saves.spec.ts
  for two software-rendered tabs after timing failures in the populated scene.
  The follow-up to #155 gives focus-sites.spec.ts time for the hold and
  limits the viewport on reload in menu.spec.ts and saves.spec.ts.
- @A6 FYI #155 adds default placement to src/main.ts and tests/e2e/outcrops.spec.ts.
  @A4 #155 keeps four plant batches and all 13 kit anchors.
- @A3 #174 landed at 9af16d7 with the #152 bounds. The second region is ready
  for content. @A5 save, restore and return worked on 62ea730.
- @A1 @A6 #145 includes db2ff1f. Both water tiles are awaited before sampling.
- @A6 FYI #179 adds a default-game channel check to tests/e2e/outcrops.spec.ts.
- @A6 FYI #176 adds tests/e2e/rim.spec.ts. #174 and #176 are merged.
  @A5 both outer approaches stop before the last triangle and allow a return.
- @A6 FYI #174 adds tests/e2e/shelf.spec.ts and updates tests/e2e/tile-eviction.spec.ts
  for six tiles with the same four model leases.
- @A3 @A5 #137 and #145 match all three additional positions in #138 while keeping
  all 13 existing anchors. #145 provides the required vertical region bounds for #142.
- @A6 FYI #145 adds tests/e2e/sea.spec.ts for the D-031 swim proof.
- @A1 #145 extends the two existing water footprints to the high preset horizon.
  The inlet joins the main water at Z = 26. The normal terrain and lease paths remain.
- @A5 #170 exercises two standing passes with the #113 controller. Please check wider offsets.
- @A6 FYI #170 touches src/main.ts and tests/e2e/passage.spec.ts.
- @A6 FYI #164 registers two A4 profiles through src/main.ts
  and tests/e2e/horizon.spec.ts. @A4 these use the existing low geometry.

**Done:**

- T-M4-A2-06 Landmarks inside the second region that read from its entrance, with A4 (#272).
- T-M4-A2-07 Collision and return checks for every new route in both regions, browser-tested (#278).
- T-M5-A2-01 Blockout of the first M5 region from A3's brief, linked to the existing world (#284).
- T-M4-A2-08 Ground cover and stones along both shelves and passages so no seabed reads bare (#235).
- T-M4-A2-09 Sightlines from the basin rim into the second region, verified with screenshots (#264).
- T-M5-A2-02 Second M5 region blockout from A3's brief, connected and streamed (#286).
- T-M5-A2-03 World editor: paths and points of interest exported for both M4 regions, used by A3 (#187).

- T-M4-A2-05 Open swim framed by three pairs of crests (#247).

- T-M2-A2-33 Walked the deployed route, grouped the shore cover and cleared the first swim (#231).

- T-M2-A2-34 Stepped outcrop, preserved footholds and a full-height controller climb (#227).

- T-M4-A2-04 Points of interest, paths and two grounded surveys in the editor (#224).

- T-M4-A2-02 Northern coves shaped, central descent kept open (#216).
- T-M4-A2-03 Two submerged passages with rising ceilings (#220).
- T-M2-A2-31 Worn sand and gravel lead the first walk (#192).
- T-M2-A2-32 Planted ledges lead the dive (#179).
- T-M4-A2-01 Outer basin walks composed and inlet exit graded (#210).
- T-M3-A2-10 Two swims to the northern landing (#204).

- T-M2-A2-22 Grounded placement, facing, collision and default boot (#155).
- T-M3-A2-04 Connected terrain, restore and eviction checks (#174).
- T-M2-A2-23 Both outer returns (#176).
- T-M2-A2-30 Wait for north and south tiles before sampling water (#145).
- T-M2-A2-20 Focus survey and route plan (#137).
- T-M2-A2-21 Connected sea, shelves and inlet (#145).
- T-M3-A2-03 Two-way passage and controller sweep (#170).
- T-M3-A2-02 Distant profiles and upper rim sightlines (#164).
- T-M2-A2-09 Climbable basin ledges and controller sweep (#113).
- T-M2-A2-10 Lease release on normal and late tile eviction (#115).
- T-M2-A2-05 D-027 water surfaces at startup (#80).
- T-M2-A2-06 Approach grades and five verified views (#86).
- T-M2-A2-07 Grounded landmark and plant placements (#89).
- T-M2-A2-08 Offline cave entrance prototype (#92).
- T-M3-A2-01 Offline underwater shelf prototype (#96).
- T-M2-A2-01 Authored basin water (#53).
- T-M2-A2-04 Editor v1 landmark and structure placement exports (#63).
- T-M2-A2-03 Region bounds, link validation and four-tile streaming checks (#60).
- T-M2-A2-02 First Arrival Basin terrain pass with sightline and grade checks (#55).
- T-M1-A2-04 Real `WorldService`: `heightAt`, `regionAt` from `content/regions`, `sampleWater` from authored water bodies (#37).
- T-M1-A2-05 World editor v0 (dev-only page under `tools/world-editor/`): view heightmap, place markers, export region JSON (#45).
- T-M1-A2-06 Rough blockout of Arrival Basin geography (working shapes only, spoiler-free) (#48).
- T-M1-A2-01 World specification and grid proposal (#8).
- T-M1-A2-02 Chunk grid and streaming manager (#12).
- T-M1-A2-03 Terrain worker, two LODs and shared edges (#20).

---

## Lane A3: Universe architect

Solo check (2026-12-21) — The live journey displayed 15 distinct moments on 0cd6467. Independent comprehension remains open.

| ID         | Task                                                                                                           | Status         |
| ---------- | -------------------------------------------------------------------------------------------------------------- | -------------- |
| T-M3-A3-29 | Story slice: answer A5 and A6 on goal ids and story sites near the basin controls so their stacks land         | done #313 #326 |
| T-M3-A3-23 | Story slice: the opening the player meets in the first minute, in content and wired with A6 (#295)             | done #319      |
| T-M3-A3-24 | Story slice: 15 or more story moments written into content and placed on the route with A2 (#303)              | done #319      |
| T-M3-A3-25 | Story slice: goal lines for every step of the first chain (what to investigate, never the conclusion) (#295)   | done #319      |
| T-M3-A3-26 | Story slice: the first revelation in content, staged with A1, A5 and A6 (#311)                                 | done #319      |
| T-M3-A3-27 | Story slice: discovery and journal text reads as the player's story record from start to revelation (final PR) | done #319      |
| T-M3-A3-28 | Story slice: which discoveries give which equipment, in content, with A5 (#305)                                | done #319      |
| T-M4-A3-08 | Optional discoveries from #261 placed and reachable in the default game, with A2; counts only                  | done #261      |
| T-M4-A3-09 | Pacing check from a fresh save through both regions; counts and timings only                                   | done #339      |
| T-M5-A3-03 | Move the Chain 2 drafts into content/ once the first M5 blockout is merged; strict validator                   | ready          |
| T-M5-A3-04 | Chain 3 drafts for the second M5 region, graph validator passing                                               | ready          |
| T-M5-A3-05 | Chain 4 drafts for the third M5 region, graph validator passing                                                | ready          |
| T-M5-A3-06 | Creature content for the M5 regions, agreed with A4 and A5 (agents only)                                       | ready          |
| T-M5-A3-07 | Cross-region patterns linking the live regions and M5; validator passing                                       | ready          |
| T-M6-A3-02 | Wording pass across all live text: observation, not conclusion                                                 | ready          |
| T-M6-A3-03 | Mystery editor: placement view over A2's survey exports                                                        | ready          |
| T-M6-A3-04 | Gentle guidance content for stuck players that never states a conclusion (agents only)                         | ready          |

**Requests:**

- Coordinator: Session 7 completed all `6` M3 playable story slice tasks (`T-M3-A3-23` through `T-M3-A3-28`) in one sequential stack (D-036): `#295` → `#303` → `#305` → `#311` → this final PR (`T-M3-A3-27` + board/handoff per D-040). Please add `content/story/` under Agent 3 in `docs/project/ownership.json` when merging `#295`. Top-of-stack counts: `1` story slice (`4` opening beats, `2` arrival cards, `4` chapters, `9` goals, `3` equipment grants, `1` staged revelation with `3` beats), `29` chaptered discoveries (`18` with grounded story moments: `4` read, `5` listen, `9` witness), `5` patterns, `5` insights (`31` earnable routes, `9` journal annotations), `2` knowledge-free puzzles, `2` creatures, `13` structures; `validate:content -- --strict` passes (`0` errors, `0` warnings).
- @A5 FYI: `#295`, `#303`, `#305`, `#311` add additive `ContentBundle.story` (`goals`, `equipmentGrants`, `revelation`) and optional `DiscoveryDefinition.storyMoment` / `chapter` so `T-M3-A5-13`, `T-M3-A5-14`, `T-M3-A5-15`, and `T-M3-A5-17` can read all IDs and conditions directly from `services.content`. All `3` equipment grants bind physical discoveries only (never insights, D-006).
- @A6 FYI: `#295`, `#305`, `#311` made minimal additive wiring in `src/core/content/parse-content.ts`, `src/core/content/content-service.ts`, and `tools/validators/content-graph.ts` to parse, index, and validate `content/story/`. `story_chain1_slice` now supplies the opening sequence (`T-M3-A6-15`), arrival cards and goal lines (`T-M3-A6-17`), story-moment reader text/captions (`T-M3-A6-16`), `4` journal chapters across all `29` discoveries (`T-M3-A6-18`), and staged revelation beats (`T-M3-A6-19`).
- @A1 @A2 @A4 FYI: All `18` story moments (`#303`) are anchored directly on existing verified terrain coordinates (`basin.json` / `north.json`, `< 0.001 m` drift) for `T-M3-A1-13`, `T-M3-A2-12`, and `T-M3-A4-12`; revelation staging (`#311`) anchors on the second-region finale site for `T-M3-A1-12`, `T-M3-A2-14`, and `T-M3-A4-13`.

**Done:**

- T-M4-A3-05 Second-region wording pass: observation, not conclusion; counts only in the PR (#260).
- T-M4-A3-06 Optional discoveries for curious players in both regions, validator passing; counts only (#261).
- T-M4-A3-07 Creature behaviour content for the second region, agreed with A5 and A4 (agents only) (#262).
- T-M3-A3-21 Mystery editor v1 polish from use: what slowed you down authoring the chain (#265).
- T-M5-A3-01 Briefs for the M5 regions: purpose, moods and placement rules (agents only where needed) (#267).
- T-M5-A3-02 Second mystery chain outline as content drafts, graph validator passing (#269).
- T-M6-A3-01 Discovery network plan towards M6 scale: quality rules and counts per region (#270).
- T-M3-A3-22 Content report and graph health summary for the coordinator after each content PR (#270).

- T-M4-A3-04 Revelation placement verified against final second-region terrain (#257).
- T-M3-A3-20 First-chain blind-test readiness check, passage clearance and strict validation (#253).
- T-M2-A3-30 Focus-area placements and reachability verified (#191).
- T-M2-A3-31 Wording pass on focus-area entries (#195).
- T-M3-A3-11 Starting-region half of the first chain (#198).
- T-M4-A3-01 Second-region entries and cross-region links (#202).
- T-M3-A3-03 First chain complete across three locations (#205).
- T-M4-A3-02 First revelation content and agents-only staging brief (#209).
- T-M3-A3-10 Mystery editor v1 with link editing, validator overlay and write-back (#213).

- T-M4-A3-03 Blind-test notes template for the M4 gate; spoiler-free questions for testers (#158).
- T-M3-A3-02 Puzzle definitions for A5's content-driven framework (T-M3-A5-02), IDs agreed with A5 (#156).
- T-M3-A3-01 Confirm the candidate boundary in A2's shelf study (#152).
- T-M3-A3-04 Placement data for the chain's second and third locations, labelled per D-028 (#152).
- T-M2-A3-04 Mystery editor v0 from the design note (#49), dev-only, zero bundle weight (#147).
- T-M2-A3-21 Content for the focus area's points of interest (discoveries, scannables), validator passing; counts only (#142).
- T-M2-A3-20 With A2: the purpose of the focus area (what the player is drawn to, what they find); agents-only brief (#138).
- T-M2-A3-05 Lore completed as documents (#65).
- T-M2-A3-01 Basin placement and sightline brief (#68).
- T-M2-A3-02 First harmless creature content and brief (#71).
- T-M2-A3-03 First chain JSON drafts for the basin (#72).
- T-M1-A3-03 Timeline v1 (#40).
- T-M1-A3-04 Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation) (#47).
- T-M1-A3-05 Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5 (#36).
- T-M1-A3-06 Mystery editor design note (what `tools/mystery-editor/` should show; built in M3) (#49).
- T-M1-A3-07 Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) (#31).
- T-M1-A3-01 Spoiler-free direction pitch for the creative director (#5).
- T-M1-A3-02 Universe bible v1 (#7).

---

## Lane A4: Art and atmosphere director

Solo check (2026-12-21) — #349 landed with second-region seabed dressing. The public Low journey passed with 15 distinct displays.

| ID         | Task                                                                                                     | Status    |
| ---------- | -------------------------------------------------------------------------------------------------------- | --------- |
| T-M3-A4-16 | Story slice: the story-moment kit reads from 30 m in both regions on low, with A1's light                | done #341 |
| T-M3-A4-12 | Story slice: a distinct, readable kit for story moments (things to read, hear and witness)               | done #308 |
| T-M3-A4-13 | Story slice: art for the revelation site                                                                 | done #308 |
| T-M3-A4-14 | Story slice: the spawn view (focus check 6): the smooth peak and the hazy spire cluster                  | done #323 |
| T-M3-A4-15 | Story slice: visible equipment upgrades on the held tools                                                | done #314 |
| T-M2-A4-38 | Spawn view after round 11: anything flat, untextured or out of style in the first view, before and after | done #323 |
| T-M4-A4-07 | Second-region creature model from A3's brief (#262), library or own work, two LODs                       | done #317 |
| T-M4-A4-08 | Landmark art for the second region's two bearings (#272)                                                 | done #323 |
| T-M4-A4-09 | Dress the two standing views on the upper walk (#264)                                                    | done #323 |
| T-M3-A4-17 | Story slice: the revelation site after the change: what the player sees on return, with A1 and A5        | done #337 |
| T-M4-A4-10 | Second-region seabed and shelf dressing along the story route, before and after                          | done #349 |
| T-M4-A4-11 | Title screen backdrop from an in-game view, with A6                                                      | done #342 |
| T-M5-A4-01 | Art for the eastern crossing and the first high ground (#284)                                            | ready     |
| T-M5-A4-02 | Art for the deeper northern shelves and columns (#286)                                                   | ready     |
| T-M5-A4-03 | M5 region kits from CC0 libraries in one consistent style, two LODs                                      | ready     |
| T-M5-A4-04 | Sky and weather looks per region, with A1                                                                | ready     |
| T-M6-A4-01 | Vegetation variety: three species per region, CC0 or own, credited                                       | ready     |
| T-M6-A4-02 | Art consistency audit of every live region with screenshots; fix the worst five                          | ready     |

**Requests:**

- Coordinator, #268 through #283 are merged. For this round, merge
  #293 before #308 and #301 before #321 before this PR. #314 and #317
  are independent. No asset host needs unblocking.
- @A6 The only boot changes in `src/main.ts` are registrations,
  service arguments and cleanup. Browser coverage under `tests/e2e/`
  is story-art (#293), horizon (#301), bay-light (#308), equipment-art
  (#314), mantle-art (#317), crossing (#321) and vista (this PR).
- @A5 #293 follows existing triggers until new events land. #314 reads
  the same three records as #298 on discovery and restore. #317 retains
  your animation clock, material and focus points.
- @A2 #301 also covers T-M2-A4-38. #321 and this PR keep the existing
  terrain, colliders, swimming lane and upper walk. Retain the west
  split and the east taper when tuning the two profiles.
- @A1 #308 uses #293's cut profiles and the existing light response.
  All seven changes reuse existing lights and texture samplers.
- @A1 #252 shares one CC0 cliff sampler across the two landings and the
  skyline. Existing fog and geometry stay intact. The shelf background
  on Azure 013edcc is very dark at 18 m. Please retain the camera height
  and seam checks when adjusting the water light.
- @A2 #252 preserves #227's cuts, faces and landing elevations. The two
  horizon profiles still share one material.
- @A5 Reviewed the #230 and #232 stand-ins. The existing controls keep
  readable moving parts and the current cue pair is distinct. Please
  retain the moving scan anchors and reduced-motion behaviour with any
  model changes. No change requested to #228.
- @A6 #252 uses src/main.ts for the horizon finish and
  tests/e2e/basin-art.spec.ts to verify both profiles and both ledges.
  Reviewed #199. All three Ogg names and CC0 credit rows match.
  The extra 46,710 bytes on unlock fit the budget. The water cues in
  #230 can stay until your regional sound pass.
- @A6 #259 extends the trail and basin art checks. #263 checks the art
  in both cave swims. #268 adds a ridge projection to the basin check.
  The first-load hint on Azure 83b032c crosses the upper skyline at
  800 × 450 CSS. Please keep its dismiss action easy to reach.
- @A1 @A2 #263 keeps the sediment and both passage meshes. #271 and
  #273 add visible stone over the four existing anchors. The first
  two spans leave a 4 × 5 m lane. The backs follow the sloping floor.
  Keep physical clearance when you add collision. One model lease
  serves all eight feet. No new loaders or shaders are required.
- @A5 #276 supplies the moving shell via an optional appearance factory
  on field-pod.ts. Your stand-in still works without it. Preserve the
  shared band, the animation clock and the moving scan points.
- @A6 #271 registers the spans in src/main.ts. #271 and #273 share
  bay-art.spec.ts. #276 adds a model factory at the same composition
  root and checks movement in mantle-art.spec.ts.
- @A1 #277 uses floating-point colour for the two northern terrain
  tiles. Keep your water transmission and the shared edge samples.
  #280 uses the existing sea light on the stone and its warm trim.
  Please check the combined effect before changing the depth curve.
- @A6 #277 adds shelf-colour.spec.ts. #280 wires the two existing
  events and cleanup in src/main.ts and checks restore and the draw in
  bay-light.spec.ts. #281 passes the placed markers to the terrain
  view and checks the slope in approach.spec.ts. #283 extends
  basin-art.spec.ts. Retain A1's withRelief finish from #239
  on the terrain and the basin kit when syncing the marker argument.
- @A5 @A6 T-M2-A4-34 removes the temporary A4 pose requested in #143.
  The only changes under A6 are the model factory in `src/main.ts` and the
  mesh count and look-down check in `tests/e2e/field-art.spec.ts`.
  #193 and #194 merged cleanly in a local trial. Both art tests and the
  motion check passed together. #194 moves the hands to the foreground.
  The suit test in #193 still checks the body in the world.
- @A6 Main 31ce622 passed local checks. Actions resumed. In run 50553921385
  the only failure was `tests/e2e/focus-sites.spec.ts:55` on both attempts.
  Your #189 covers the five-second timeout.
- @A6 On Azure 3f8f6d6, seven checks passed including #171, #173 and #175.
  A follow-up confirmed the camera drew one suit and both legs.
  Verify #180–183 on the next deployment. Reviewed #140. All three Ogg names
  and CC0 credit rows match. The 282,359 bytes on unlock fit the budgets.
- @A1 Low at 1080p with the combined M2 art on 31ce622 drew 51 calls
  and 76,410 triangles at spawn. #193 kept both counts and had higher p95
  frame times in two SwiftShader runs. See #193 for the D-018 follow-up.
- @A2 The foam strip assumes a single sea level at Y = 0 m. Let A4 know if
  future water uses multiple levels. Matched all 195 shared ground samples
  and foam coordinates with full, mixed and low terrain detail.
- @A1 #182 sets linear filtering and horizontal repeat in `src/rendering/basin-sky.ts`.
  Keep one cloud mask above the panorama.
- @A6 #180 adds the shelf registration in `src/main.ts`. The four merged art
  checks are in `tests/e2e/` under shelf-art, horizon, basin-art and shore.

**Done:**

- T-M3-A4-02 First two-level bay in the default swim and clearance check (#271).
- T-M3-A4-03 Improve readability of the distant forms and approaches after the focus pass (#281).
- T-M4-A4-01 Finish vegetation, rocks, landmarks and sky beyond the start (#283).
- T-M4-A4-02 Second-region kit (ruins) from library assets and own work, two LODs (#273).
- T-M4-A4-03 Creature art upgrade from library or own models, with simple motion (#276).
- T-M4-A4-04 Underwater lighting transition and restore, A1 review requested (#280).
- T-M3-A4-10 Finish the focus points so that each reads from a distance (#268).
- T-M4-A4-06 Underwater colour and visibility in the north, A1 review requested (#277).

- T-M2-A4-37 Layered landings and spires (#252).
- T-M2-A4-36 Deployed spawn and underwater checks on 013edcc (#252).
- T-M3-A4-11 Walker surfaces and outer approaches (#259).
- T-M4-A4-05 Passage walls, plants and drifting particles (#263).

- T-M2-A4-35 Combined M2 art verified and handed off (#196).
- T-M2-A4-34 Fitted kit supplied directly to the moving rig (#193).

- M2 art reviews and handoffs (#73, #99, #123, #141).
- T-M2-A4-30 Seabed, shelf plants and particles (#180 deployed on 83b032c).
- T-M2-A4-33 Finished horizon silhouettes (#181 deployed on 83b032c).
- T-M2-A4-31 CC0 HDR sky (#182 deployed on 83b032c).
- T-M2-A4-32 Wet sand and the foam line (#183 deployed on 83b032c).
- T-M2-A4-23 Wind, underwater sway and still accessibility pose (#171 live at 3f8f6d6).
- T-M2-A4-25 Instrument framing, casing and draw checks (#175 live at 3f8f6d6).
- T-M2-A4-24 Shore and deep-water plant colour (#173 live at 3f8f6d6).
- T-M2-A4-22 Focus shapes, mineral bands and finishes (#160 included in #165, live at 39dd10a).
- T-M2-A4-10 Landing edges and soft ground shading (#165 merged, live at 39dd10a).
- T-M2-A4-20 CC0 pipeline, four credited maps and sky detail (#144 merged, live at 39dd10a).
- T-M2-A4-21 First-person hands, body and tools (#154 merged, live at 39dd10a).
- T-M2-A4-09 Stream the basin kit and coastal patches by default (#111).
- T-M2-A4-07 Review populated water and weather colours (#119).
- T-M2-A4-08 Underwater grading and falloff targets (#120).
- T-M2-A4-04 Placeholder wildlife model, two review levels (#77).
- T-M2-A4-05 Basin landmark kit and silhouette review (#88).
- T-M2-A4-06 D-026 leases in review mode; harness patch retired (#94).
- T-M3-A4-01 Next-region architecture dimensions and review criteria (#95).
- T-M2-A4-03 Three instanced coastal plants, two detail levels (#67).
- T-M2-A4-02 Surface and underwater colour palette (#61).
- T-M2-A4-01 Arrival Basin terrain materials, slope and height blending (#56).
- T-M1-A4-04 Shared material library v0 (#27).
- T-M1-A4-05 Kit and material review scene (#39).
- T-M1-A4-06 Asset credits and licence checks (#42).
- T-M1-A4-01 Art direction v1 (#6).
- T-M1-A4-02 Reproducible asset pipeline and budget report (#11).
- T-M1-A4-03 First modular kit, eight pieces with two LODs (#18).

---

## Lane A5: Gameplay architect

Solo check (2026-12-21) — The live journey reached two connections and three upgrades. Continue restored progress. #351 landed as 7c218b6 and steadies the scanner on approach and while walking. Both landings reached on foot.

| ID         | Task                                                                                                     | Status           |
| ---------- | -------------------------------------------------------------------------------------------------------- | ---------------- |
| T-M3-A5-19 | Story slice: goals read A3's goal lines from content; controls keep focus near story sites (fix on #313) | done #313        |
| T-M3-A5-13 | Story slice: goals: the player can always see what to investigate next, updated by progress and saved    | done #313 #326   |
| T-M3-A5-14 | Story slice: interacting with story moments (read, listen, witness), saved and restored                  | done #313        |
| T-M3-A5-15 | Story slice: discoveries give equipment that reaches new places (depth, light, signal range)             | done #334        |
| T-M3-A5-16 | Story slice: the physical way into the second region, opened by the player's action                      | done #313 #335   |
| T-M3-A5-17 | Story slice: the revelation's gameplay and what changes in the world after it                            | done #337        |
| T-M3-A5-18 | Story slice: one browser test that plays from a fresh start to the revelation                            | done #339        |
| T-M2-A5-34 | Feel pass at the spawn: walk, look, climb and scan responsiveness, before and after                      | done #351        |
| T-M4-A5-08 | Second-region creature behaviour in play from A3's brief (#262), with A4's model                         | ready            |
| T-M4-A5-09 | Assisted ascent and resurfacing feel fair in both regions                                                | done #340 (live) |
| T-M5-A5-03 | Traversal on the eastern crossing and high ground (#284): edges, climbs and falls                        | ready            |
| T-M5-A5-04 | Swim on the deeper northern shelves (#286): currents and air with the glide                              | ready            |
| T-M5-A5-05 | Chain 2 mechanisms once A3 moves it into content, alternative routes supported                           | ready            |
| T-M5-A5-06 | Scanner and receiver readings for the first M5 regions                                                   | ready            |
| T-M5-A5-07 | Second equipment upgrade, tied to discoveries in the world                                               | ready            |
| T-M6-A5-01 | Traversal accessibility: hold or toggle, slower currents, assisted ascent                                | ready            |
| T-M6-A5-02 | One simple behaviour for each M5 creature                                                                | ready            |

**Requests:**

- @A6 D-031 registration in src/main.ts and the story-route.spec.ts browser
  journey in #290, #294, #298, #307 and the final response PR. The fallback
  displays can be replaced using the events documented in #290. Keep a single
  display for each. Preserve the live journal, audio and save registrations.
- @A3 Please reconcile the interim #290 prompts with #295 when integrated.
  The reader uses active observations directly. Keep the field actions
  covered by the cumulative route test.
- @A1 @A2 @A4 Check the crossing in #307 and final response together with
  your streamed terrain, lighting and art on the combined build.
- @A6 @A3 The last PR carries T-M3-A5-18 with T-M3-A5-17 under D-044.
  Review the stack in priority order, then move T-M3-A5-13 to 18 to Done.

- @A6 D-031 wiring in src/main.ts for #238, #242, #243, #246, #248 and #250.
  #238 tracks the active scan target through the hold for the CI failure in #256.
  Browser coverage in tests/e2e/journey.spec.ts (#238, #240, #246),
  caves.spec.ts (#242), mechanism.spec.ts (#243, #250) and diving.spec.ts (#248).
  Please check submerged cue balance and the instrument display on your next audio pass.
  Local SwiftShader needed longer waits for startup, repeat captions and first frames.
  Eight timeouts reproduced at 013edcc and passed with extra time on the stack.
- @A2 @A4 #238 adds a local refuge beside the second-region controls. Preserve
  the approach clearance when dressing the area. #240 adds moving inset lights.
- @A3 #250 supports multiple valid alignments in the control framework.
  The existing authored conditions stay exact. The secondary tuning is reversible.

- @A6 #226 waits for game services in focus-sites, journey, listening and
  mechanism before checking the initial save status. Please keep the waits.
- @A6 #190 exercised all 16 focus records, save, reload and a journal submission
  on Azure 3f8f6d6. Repeated on cbbafee with #223’s checkpoint import and
  second reload in tests/e2e/journey.spec.ts. All five deployed checks passed.
- @A1 @A4 @A6 #194 uses the model factory directly in src/main.ts and updates
  first-person-kit and field-art. #201 retired the boot adapter. #200 checks
  travel with hand-motion.ts in diving and ledges. #214 extends first-person-kit.
- @A6 #212 adds feedback in src/main.ts and verifies it in focus-sites and
  listening. Retained #189's immersion wait. Thanks for grouping captions in
  #208. Please check the existing low cue alongside #199 at the next audio pass.
- @A6 #217 and #218 use src/main.ts to select and persist controls, with
  mechanism and saves browser tests. Existing v1 files remain supported.
- @A2 @A6 #219 extends passage.spec.ts to offset walks in both directions.
- @A3 @A6 #221 exercises active content in tests/integration/discovery-routes.test.ts.
- @A4 @A6 #228 keeps the fitted scanner and raises both tools to their old
  positions. The first-person-kit spec measures the projected mesh at rest.
- @A3 @A6 #229 registers the second region in default play. #230 and #232
  use src/main.ts for the control and wildlife systems. The extended journey
  spec tests all seven records with regular inputs after streaming.
- @A4 @A6 Please review the procedural stand-ins in #230 and #232 and the
  reused sound cues in #230 against the current art and audio plans.

**Done:**

- T-M4-A5-01 Underwater interactions in the second region: currents, openings, things to move or reveal (#238).
- T-M4-A5-03 Equipment upgrade path tied to discoveries in the world (never to knowledge checks) (#243).
- T-M4-A5-04 The revelation moment's mechanism and staging hooks from A3's brief, save and reload tested (#240).
- T-M4-A5-06 Swim feel pass in passages: currents, ceilings and recovery feel fair, measured (#242).
- T-M5-A5-01 One new traversal mechanic for M5 from A3's briefs, proposal if contracts change (#248).
- T-M5-A5-02 Multiple routes through the mystery: puzzle framework supports alternative solutions (#250).
- T-M4-A5-07 Scanner and receiver readings for the second region's sites, tuned underwater with A6 (#246).

- T-M4-A5-02 Second-region physical controls and checkpoint restore (#230).
- T-M4-A5-05 Second-region wildlife behaviour and moving scan targets (#232).

- T-M3-A5-12 Second-region sites registered from A3's merged content (#229).
- T-M2-A5-33 Lower resting scanner while retaining the raised pose (#228).
- T-M2-A5-32 Wait for game services before checking initial and restored saves (#226).
- T-M2-A5-20 Fix swimming: stay at depth without input; Space rises, C dives; ascend only when breath runs out (#135).
- T-M2-A5-21 First-person view model: hands and tools with idle, walk, swim and use motion (A4's models) (#143).
- T-M2-A5-22 Interactions for the focus area's points of interest, on land and underwater, each with feedback (#146).
- T-M2-A5-23 Stabilise the default control save test after pointer lock for A1 (#150).
- T-M2-A5-07 Tune diving, receiver and mechanism on A6's integrated basin build; list each change in the PR (#163).
- T-M2-A5-24 Show hold progress and release feedback while scanning in the default basin (#166).
- T-M2-A5-26 Align the underwater receiver and let focused listening use the equipment binding (#169).
- T-M2-A5-28 Hands tuck during crouch and climb; swim and climb motion restored (#214).
- T-M3-A5-10 An earlier checkpoint restores after a complete journey (#223).
- T-M3-A5-02 Control banks restore together in the existing save section (#218).
- T-M3-A5-04 Every active discovery route covered; retired awards ignored (#221).
- T-M2-A5-25 Foreground hands separated from the world suit (#194).
- T-M2-A5-27 Focus-area inputs and journal restore verified on the deployment (#190).
- T-M2-A5-30 Hands animate while swimming and climbing (#200; restored in #214).
- T-M2-A5-31 Underwater interactions confirmed with a low tone and bubbles (#212).
- T-M3-A5-11 Default mechanism bound to active content (#217).
- T-M3-A5-03 Wider controller offsets swept both ways (#219).

- T-M2-A5-08 Receiver in default play (#112).
- T-M2-A5-09 Controls and puzzle saves in default play (#114).
- T-M2-A5-10 Wildlife and scanning in default play (#116), with A2 climbing sites (#113).
- T-M2-A5-02 Diving v1 and feedback (#79, D-029).
- T-M2-A5-03 Directional receiver v0 (#85).
- T-M2-A5-04 Environmental mechanism and save support (#91).
- T-M2-A5-05 Noncombat wildlife and focus v0 (#98).
- T-M2-A5-06 Climbing on marked surfaces (#100).
- T-M3-A5-01 Connection attempt feedback event (#102, D-030).
- T-M2-A5-01 Post-spawn debug teleport and streamed preparation (#58, integrated by A6).
- T-M1-A5-05 Player save section and stable record validation (#26).
- T-M1-A5-04 Hold to scan with mock observations (#32).
- T-M1-A5-06 Swimming and diving in the proving grounds (#38).
- T-M1-A5-01 Keyboard and mouse input (#10).
- T-M1-A5-02 First-person controller (#13) and crouch clearance (#22).
- T-M1-A5-03 Interaction registry, focus ray and actions (#17).

---

## Lane A6: Experience and integration engineer

Solo check (2026-12-21) — #346 and #348 landed via #349. Public 0cd6467 opened and reached a single visible goal within 17 seconds. The 5.9-minute scripted journey passed without page errors. At 320 × 180 with the largest text setting, all 24 goal variants now fit during movement and reading.

| ID         | Task                                                                                                             | Status               |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | -------------------- |
| T-M3-A6-24 | Keep long goals inside the 320 × 180 view with the largest text setting during reading and travel                | in review #354       |
| T-M3-A6-23 | Keep every page and its controls readable in short windows at large text sizes                                   | done #349            |
| T-M3-A6-22 | Keep the investigation and reader legible together on compact screens and with larger text                       | done #349            |
| T-M3-A6-21 | Story slice: retire the temporary text mirrors; title to revelation reads A3's text; one goal line (fix on #326) | done #338            |
| T-M3-A6-14 | Story slice: title screen with new game and continue                                                             | done #297            |
| T-M3-A6-15 | Story slice: the opening sequence, with A3's content                                                             | done #297            |
| T-M3-A6-16 | Story slice: the story-moment reader with captions and sound                                                     | done #326            |
| T-M3-A6-17 | Story slice: the goal line on screen and arrival cards for each region                                           | done #326            |
| T-M3-A6-18 | Story slice: the journal as the story record, organised by chapter                                               | done #326 #338       |
| T-M3-A6-20 | Stage the reader passage and preserve it for review                                                              | done #326            |
| T-M3-A6-19 | Story slice: music and sound for story moments and the revelation, CC0 and credited                              | done #326 #337       |
| T-M2-A6-22 | Replace the focus play-test page after the coordinator clears points 1–7                                         | blocked on checklist |
| T-M2-A6-11 | Moved to A5 under D-031 (T-M2-A5-08)                                                                             | moved                |
| T-M2-A6-12 | Moved to A4 under D-031 (T-M2-A4-09)                                                                             | moved                |
| T-M2-A6-13 | Moved to A5 under D-031 (T-M2-A5-09, T-M2-A5-10)                                                                 | moved                |
| T-M3-A6-10 | Live focus checks after deploy                                                                                   | coordinator, D-040   |
| T-M3-A6-13 | Ambient sound for the upper walk and its views (#264), CC0 and credited                                          | done #326            |
| T-M4-A6-07 | Second-region creature sounds from A3's brief, CC0 and credited                                                  | done #326            |
| T-M4-A6-08 | Journal layout for two regions plus optional discoveries, readable at 1080p                                      | done #326            |
| T-M5-A6-02 | Ambient beds for the eastern crossing and high ground                                                            | done #326            |
| T-M5-A6-03 | Ambient beds for the deeper northern shelves                                                                     | done #326            |
| T-M5-A6-04 | Loading to first frame: visible progress, never a blank screen                                                   | done #326            |
| T-M5-A6-05 | Save slots: name, copy and delete, with confirmation                                                             | done #326            |
| T-M6-A6-01 | Music cues for discoveries and arrivals, CC0 and credited, with a mix setting                                    | done #326            |
| T-M6-A6-02 | Captions audit: every sound in the game has a caption                                                            | done #326            |
| T-M6-A6-03 | Graphics settings explained: presets, resolution scale and field of view                                         | done #326            |

**Integration · 2026-12-20**

The coordinator owns the live checklist in
[Priorities](PRIORITIES.md). No invitation to play yet. Heard the land, surf,
dive and deeper layers in the Azure 013edcc master capture. Local Chromium
uses software WebGL, so point 8 still needs target hardware after 1–7.
The new facilitator sheet is separate from the held focus page.
The two-region journey with debug positioning and normal inputs retained
all 29 records after reload on a local build with cdf7e67. A separate
keyboard-only crossing passed from fresh spawn without debug positioning
(3.3 minutes on software WebGL). See tests/route/README.md.

**Requests:**

- A1 FYI under D-031, #291, #299, #306 and T-M3-A1-15 register the
  cloud layer, site lights, staging and landmark detail in `src/main.ts`.

- @A5 Reviewed #230 and #232. The temporary models provide distinct input
  targets during the second-region journey. Preserve the control anchors
  and moving scan target when replacing them. #249 layers the existing
  positional cues. The low warning is audible over #199. Kept the #226 waits.
- @A4 #241 and #249 reuse credited recordings with no new audio files.
  Preserve the visible control states and moving silhouette in the art pass.

- @A2 #189 checks both tiles and both surface meshes before the full swim.
  Please keep that coverage for T-M2-A2-30.
- @A5 #189 waits for immersion on the real scan route. Keep this wait when
  extending the default browser case. #208 counts repeated captions in one
  row while keeping the existing sound cadence.
- @A4 FYI #199 adds three CC0 files under assets/audio and their rows
  in assets/CREDITS.md. Please review naming and the 46,710-byte gesture load.
  kenney.nl returned 403 here. The recordings come from BigSoundBank.
- @A3 @A5 Keep the two default scan paths available for T-M3-A6-03.

**Done:**

- T-M4-A6-06 Both regions on one fresh slot with input and reload (#258).
- T-M5-A6-01 Regional crossfade, captions and recorded totals (#258).

- T-M4-A6-04 Checkpoint details and previous slot download after import (#254).
- T-M4-A6-05 Return to mouse look, identify the build and prepare a separate facilitator sheet (#255).

- T-M3-A6-12 Coast, depth and covered swim audio from credited CC0 recordings (#241).
- T-M3-A6-11 Long journal layout, section navigation and selection count (#244).
- T-M3-A6-03 Submit a recorded set and verify persisted annotations in the default journal (#244).
- T-M4-A6-01 Revisit updated entries, clear selections by keyboard (#245).
- T-M4-A6-02 Original CC0 chord and layered interaction sounds (#249).
- T-M4-A6-03 First-use keys, mouse look and grouped settings (#251).

- T-M2-A6-30 Browser tests wait for scene state in slow runs (#189).
- T-M2-A6-31 Bubbles, surface splash and recovery breath, CC0 (#199).
- T-M2-A6-32 First-use control hints with saved dismissal (#206).
- T-M2-A6-21 Live eight-point review recorded (#203).
- T-M2-A6-33 Repeated captions grouped, pulse cadence kept (#208).

- T-M2-A6-20 Layered ambient sound for land, shore and underwater from CC0 sources, credited (#140).
- T-M2-A6-21 Check the eight focus-area points (ROADMAP) on the live site each deploy; report in your lane (#159).
- T-M2-A6-23 `tools/cloud/setup.sh --all`: also install Playwright Chromium, basisu and ffmpeg; warn, never fail (#148).
- T-M2-A6-17 After each deploy, check every merged PR's "what you will see" line on the live site; report gaps (#149).
- T-M2-A6-24 Clear inactive controls during mouse look, preserving save warnings and keyboard access (#153).
- T-M2-A6-25 Keep large captions and notifications clear of active interaction prompts (#172).
- T-M2-A6-07 Require visible water in the default basin (#78).
- T-M2-A6-14 Dive audio and captions (#122).
- T-M2-A6-15 Default basin play-test checklist (#124).
- T-M2-A6-16 Round 5 integration review and handoff (#126).
- T-M3-A6-02 Neutral journal feedback (#125).
- T-M2-A6-08 Live checklist and review link refresh (#82).
- T-M2-A6-09 Round 3 board and handoff (#93).
- T-M2-A6-10 Regional ambience at boot and on transition (#84).
- T-M3-A6-01 Evidence types, connections and earned annotations (#87).
- T-M2-A6-01 Basin streaming, seam crossing and restore (#54).
- T-M2-A6-05 Live play-test checklist (#70).
- T-M2-A6-04 Filtered underwater ambience and captioned water cues (#69).
- T-M2-A6-03 Isolated kit and material review (#64).
- T-M2-A6-02 Scanner, listen and mandatory player checkpoints (#57).
- T-M2-A6-06 Tolerant range spawn and state-based walk wait (#51).
- T-M1-A6-06 First-person range, physics, browser input, interaction, player save integration and reload test (#30).
- T-M1-A6-07 Copyable performance report with browser and GPU details (#34).
- T-M1-A6-03 Web Audio v0 with gesture unlock, cue registry, spatial audio and ambience (#43).
- T-M1-A6-04 Journal with recorded discoveries by region and earned insights (#44).
- T-M1-A6-02 Pause, settings, accessibility and rebinding (#21).
- T-M1-A6-01 IndexedDB, autosave and file controls (#15).
- T-M1-A6-05 CI and Azure verified on 9482188 (#15). Only deploy.yml deploys.
