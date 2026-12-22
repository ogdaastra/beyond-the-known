# Game design

This is the whole game as the creative director wants it, without spoilers. It merges their original
brief with what has been decided since. The mystery itself lives in `docs/lore/` (spoilers), and how
far each part has got is in [features.json](../project/features.json).

Where this and an older document differ, this one is right. The brief as the director wrote it is kept in
[ORIGINAL_PROMPT.md](../project/ORIGINAL_PROMPT.md) as a record. Its working rules are out of date.

Lists here give direction. Fit them to the planet and its story, and add better ideas when you have
them. The [design pillars](DESIGN_PILLARS.md) decide between two good ones.

## Vision

You arrive alone on a planet that should not exist the way it does. Everything you need to understand
it is already in front of you: in the architecture, the signals, the creatures, the water and the sky.
Nobody explains anything. You learn, build a home, go further, and every revelation changes what the
places you have already been mean.

Beyond the Known is a first-person, open-world game of alien exploration, survival, crafting and
mystery on one enormous, connected, handcrafted planet. The planet was there long before the player
and will go on without them.

Three games are studied for their principles only. This one has its own universe, look, technology,
animals and story.

- **Subnautica:** immersion, vulnerability, fear of the unknown, beautiful and intimidating
  ecosystems, vehicles and habitats, and the comfort of coming home.
- **Outer Wilds:** progress through knowledge, linked mysteries, independent deduction, and
  discoveries that reinterpret earlier ones.
- **No Man's Sky:** scale, alien beauty, strange geology and skies.

**Player fantasy:** being the first mind to truly understand something ancient and vast, and earning
that understanding yourself.

**Thoughts to protect.** If a change makes these less likely, it is the wrong change:

> "How far does this go?" "What is down there?" "How am I supposed to reach that?" "What made that
> sound?" "That explains what I found earlier." "Wait, that changes everything." "I want to come back
> here with better equipment." "I wonder what happens if I try this."

Survival, crafting and gathering serve the mystery and never bury it.

## The loop

Explore somewhere unfamiliar. Find something interesting, dangerous or out of reach. Look into the
evidence and materials nearby and learn what is in the way. Gather or recover what is needed. Go home,
make, repair or improve something. Prepare, go back, and discover something that changes where you want
to go next. Build an outpost where it helps.

Different players should take different routes through this. Allow other approaches, shortcuts and
discoveries out of order.

## What the player can do

- **Move** with physical presence: walk, run, crouch, jump, climb, swim and dive.
- **Scan** something to record it and read its structure and composition.
- **Listen** with the signal receiver, where direction and pattern matter.
- **Act** on the world: use, touch, read and listen. Mechanisms answer to actions, not to flags.
- **Think** in the journal: evidence by region and kind, links the player makes, and insights earned.
- **Leave and come back.** Saves are local, automatic and manual, can be exported, and never lose more
  than a few minutes.

## Three progressions

### Knowledge

Explore → observe → record → connect → understand → apply.

- A **discovery** is evidence: a neutral journal entry made by scanning, listening or paying attention.
- An **insight** is understanding. The player earns it by linking the right entries by hand or by
  solving the thing it explains, and it is written as their own realisation. Earlier entries gain notes.
- Mechanisms never check insights. Anyone who does the right thing succeeds, from the first minute.
- A discovery may need an earlier one only where recognition does ("the same signal as before"). That
  never blocks physical access.

### Technology

Gather, salvage, recover blueprints, fabricate, improve, experiment. A physical limit may need
equipment. An idea never does. Each important upgrade gives a new ability, opens something, sends the
player back to an earlier place, and leaves earlier equipment useful.

### Infrastructure

Shelter, storage, power, fabrication, research, docks, remote outposts, then a mobile headquarters.
Players should feel they have made a home on an unfamiliar planet.

## World

One planet, six connected regions (working names), and no more planets.

| Region          | Role                                                             | Milestone |
| --------------- | ---------------------------------------------------------------- | --------- |
| Arrival Basin   | Starting area. Teaches looking, listening and recording.         | M4        |
| Submerged Ruins | Second area. Diving, interconnected clues, the first revelation. | M4        |
| Silent City     | Expansion                                                        | M5        |
| Drowned Expanse | Expansion                                                        | M5        |
| The Fracture    | Expansion                                                        | M5        |
| The Hollow      | Expansion                                                        | M5        |

- The core world is handcrafted, not generated. It streams without loading screens.
- Go down and up as well as across: deep dives, climbing, caves, underground water, vast chambers,
  narrow passages, hidden entrances, natural shortcuts and exceptional viewpoints.
- Make it feel larger than the playable space through composition, air and believable far scenery.
- **Every region has** a distant silhouette, landmarks, its own materials, meaningful discoveries,
  storytelling in the environment, its own animals, plants, light, sound and dangers, progress in
  technology, optional secrets, reasons to come back, a way home and links to other regions.
- **Places to draw on** inside the six regions: turquoise shallows, colourful reefs, towering
  biological forests, translucent plants, mineral deserts, giant crystals, underground oceans,
  suspended rock, waterfalls into cloud, abyssal trenches, volcanic caverns, thermal vents, subglacial
  lakes, great voids, glowing forests, wetlands and natural arches.
- No empty ground that only adds travel time.

## Look

Premium stylised realism: striking, atmospheric and believable, within what a browser can draw.
[ART_DIRECTION.md](ART_DIRECTION.md) has the working rules.

- **Light:** scattering air, shafts, soft and contact shadows, bounce, glowing life, warm interiors,
  headlights and torches, gentle bloom, controlled exposure and changes of light over time.
- **Water is a major priority:** moving surface, reflection, refraction, caustics, colour and light
  lost with depth, sediment, drifting life, bubbles, shafts, a real change at the surface, and
  convincing views through habitat and vehicle windows. Shallow water invites. Deep water is enormous
  and increasingly intimidating.
- **Movement everywhere:** plants in wind and current and around the player, particles, weather,
  schools, passing shadows, steam, machinery, ventilation and propulsion.
- **Sky:** day and night, sunrise and sunset, changing cloud, distant bodies, alien phenomena, stars
  and weather fronts seen coming.
- **First person:** visible hands and suit, well-made tools with working displays, animations for
  using, scanning, gathering, entering and leaving, droplets and condensation on the visor, breathing
  and swimming motion. Reduced motion is always available.

A player should be able to stop almost anywhere interesting and enjoy what they see. Placeholder
shapes, flat light, empty ground, repeated props, floating objects, seams and fog that hides unfinished
work are never finished art.

## Materials and gathering

- 30 to 50 materials that matter, in families: common stone and ore, biological, crystalline, salvaged
  technology, extreme-environment, and exotic ones tied to the story.
- Many ways to get them: breaking outcrops, cutting seams, harvesting, sampling, opening sealed
  compartments, recovering machinery, parts and blueprint fragments, and extracting dangerous materials
  with the right tool.
- They occur where the ground says they should, so players learn to read the land. The scanner says
  what is known about a material and where it occurs.
- No grinding, no currency, no long chains, and nothing essential that can be lost for good. Sites
  recover, and other sources exist.

## Pack, making and equipment

- Pack, equipment slots, quick tools, and storage in homes and vehicles, with stacking, splitting,
  sorting, quick transfer, comparison, recipe tracking and a clear message when full. Fast to use.
- Fabricators show what is needed, held and missing, the result, the power and the blueprint. They make
  tools, power, parts, modules, vehicles and upgrades, and they refine, repair and recycle.
- A job spends everything together at the end or nothing at all. Nothing is ever duplicated or lost,
  even if it is cancelled or the game is saved half-way.
- Chains are at most three steps, and nearly everything is one trip from the bench.
- Blueprints come from looking at things: scanning, fragments, damaged machines, research, experiments.
- **Equipment to grow into:** scanner, suit, torch, receiver, cutter, repair tool, better air and
  swimming, portable power, propulsion, a habitat builder, sensors, batteries, protection from
  pressure, heat and hazards, research tools, heavy gear and experimental technology. Every upgrade has
  an effect the player can see.

## Vehicles

Five original vehicles, each fun to travel in and each still useful after the next.

| Vehicle     | What it is                           | What makes it worth having                                                                                                                                                                    |
| ----------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Skimmer** | Handheld underwater drive            | Speed with the player still exposed: bursts, braking, currents, charge.                                                                                                                       |
| **Strider** | All-terrain rover                    | Suspension, grip, cockpit, cargo, lights, field repairs and righting itself. The route you choose matters.                                                                                    |
| **Manta**   | Small enclosed deep-water craft      | Wide view, buoyancy, breathable cabin, hull and pressure warnings, quiet running, docking. Upgrades trade speed, range, storage, view, quiet and strength.                                    |
| **Atlas**   | Heavy walking exploration suit       | Extreme pressure, heavy extraction, manipulators, strong light, controlled descent and always a way back up. It feels heavy.                                                                  |
| **Horizon** | Large mobile expedition headquarters | A late-game achievement built in stages, with an interior you walk through while it moves: cockpit, windows, engine room, stores, workshop, laboratory, quarters and a bay for smaller craft. |

- All of them need building, power, instruments, damage, repair, upgrades and storage. Position,
  condition, charge and cargo persist.
- The player can leave Horizon's controls, walk its rooms, look out, manage its systems and launch
  smaller craft. It is the most impressive thing in the game and a home that moves.
- A stranded player always has a way back. A vehicle is never a teleport menu.
- Prove moving interiors, docking, collision, saving and streaming on a small scale before building
  Horizon at full size.

## Habitats and power

- Build on land and under water, from a first shelter to several outposts. Modules: foundations and
  supports, corridors, junctions, airlocks, glass and panoramic rooms, multipurpose rooms, laboratory,
  workshop, stores, quarters, vehicle docks, growing rooms, aquariums, power, charging, outside lights,
  remote monitoring, furniture and decoration.
- Preview, rotate, snap, check the ground and connections, pay, watch it build, move it, take it apart
  and get the materials back.
- Solar and geothermal power, storage, distribution, low-power warnings and emergency power. Different
  sources suit different places.
- Building never blocks an essential route, find, mechanism or entrance. Taking apart protects people
  inside, stored items and the way out.
- Coming home should feel good: warm light, familiar machine sounds, comfort, and the alien world
  outside the window. A small shelter is worth having. A large habitat is an achievement.

## Wildlife

- Ecosystems that work without the player: microorganisms, schools, grazers, scavengers, territorial and
  curious animals, predators, migrating species and enormous megafauna.
- They feed, rest, hunt, flee, investigate, follow, school, migrate, defend and keep day and night. They
  react to each other, to weather, and to light and engine noise. Some are drawn to light and others
  avoid it.
- An animal warns before it attacks, and lets go. Some can damage vehicles. Some huge ones are harmless.
- **Megafauna:** heard long before they are seen. Use silhouettes, low sound, moving water, disturbed
  sediment, fleeing schools and passing shadows. The player should struggle at first to grasp the size.
  Encounters follow from the ecosystem, not from a repeating script.
- No combat (D-019). A shove after a clear warning is the most that an animal does (D-058). Players survive by watching, preparing, hiding, retreating and using equipment.

## Survival and danger

- Air, power, temperature, pressure, hull, bad air, toxins, radiation where it fits, exposure, currents,
  storms and animals.
- Danger warns through the world, instruments, sound and captions early enough to choose. The tension
  comes from going somewhere you are not ready for.
- Everything is recoverable. No unavoidable dead ends, and no permanent loss of equipment.

| Mode                     | Feel                                                   |
| ------------------------ | ------------------------------------------------------ |
| **Explorer**             | Relaxed. Fewer costs, generous recovery.               |
| **Expedition** (default) | Preparation and resources matter. No hunger or thirst. |
| **Survival**             | Hunger, thirst and more danger, with harsher recovery. |

Every mode contains the whole mystery (D-057). Sleep can pass time safely. Permanent death exists only as a
separate choice, confirmed when a new save starts.

## Sound

- Spatial ambience, directional animal calls, filtering under water, surface transitions, breathing,
  footsteps by material, tools, a distinct sound for each vehicle, hull and pressure, machinery, wind,
  rain, storms and caves.
- Sound tells distance, scale and danger. Silence is used on purpose.
- Music supports discovery, wonder, isolation, tension, relief and major moments, and stays out of the
  way otherwise.

## Interface

- Restrained and readable, with working displays on tools and vehicles in place of HUD clutter.
- **Exactly one current direction** is on screen: what to look into, never the conclusion. No quest list
  and no clutter of markers. Optional help is there for a player who is really stuck.
- Keep the scanner, receiver, journal, hand-made connections and insight notes at the centre.

**Accessibility baseline:** keyboard and mouse with rebindable keys, sensitivity and inversion, field of
view, reduced motion, captions for meaningful sounds, no reliance on colour alone, larger text (100% and
150%), keyboard menus, pause anywhere and quality presets. Everything stays readable at 320×180, 640×360,
normal desktop sizes and in a resized window.

## Size and length

- 150 to 250 meaningful discoveries. Pickups, repeat scans and recipes don't count.
- About 15 to 25 hours for the story, 30 to 45 for most players and 60 to 80 or more for everything.
  Building and roaming are open-ended.
- The opening journey, from New game to the first revelation, takes 30 to 45 minutes on a first play.
- These are targets to test with real players. Never pad them with waiting, travel or repetition.
- The player can keep exploring and building after the ending.

## Out of scope

Combat, more planets, multiplayer, mobile and touch, voice acting, procedural core content, AI-generated
media, and anything that costs money.

## Questions to ask of the finished game

Does it feel like one coherent world? Would someone stop to look? Does a small area hold something worth
finding? Do homes feel like homes and vehicles like journeys? Does the player form theories, and does a
revelation change them? Would someone want to come back tomorrow? The
[success questions](DESIGN_PILLARS.md#success-questions) rank what matters most.
