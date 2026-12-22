# src/expedition

Carrying, gathering and making things, and the survey craft that serves as the first home.

| File                              | Holds                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `inventory.ts`                    | Slots and stacks. Every change is all or nothing.                                 |
| `expedition.ts`                   | Pack, locker, worn equipment, recipes, bench charge and the `expedition` save.    |
| `deposits.ts`                     | Gathering sites: one batch per kind, targets within 7 m, hold to work or survey.  |
| `survey-craft.ts`                 | The craft: hull, cabin, colliders, fabricator and locker.                         |
| `kit-menu.ts`                     | Pack, Make and Field guide screens. Pauses the game.                              |
| `item-feed.ts`                    | Short lines for what was gained and what the tracked recipe still needs.          |
| `salvage.ts`                      | Equipment sleds: hatches, sealed bays and data plates, each recovered once.       |
| `sled-model.ts`                   | The sled, its two hatches and its canopy, fallen or floating.                     |
| `skimmer.ts`                      | Handheld drive: charge, instruments, wake and sound. Movement is `player/tow.ts`. |
| `skimmer-model.ts`                | The drive as held in both hands, with a live charge strip.                        |
| `survey-pick.ts`, `arc-cutter.ts` | The two hand tools.                                                               |
| `habitats.ts`                     | Every rule for building: placing, joining, power, taking apart, saving. No scene. |
| `habitat-shapes.ts`               | Size, openings and sockets of each module, in metres.                             |
| `habitat-models.ts`, `-fittings`  | One authored model per module: hull, cabin, glow, glass.                          |
| `habitat-solids.ts`               | What each module stops a body with, and what can be aimed at.                     |
| `habitat-view.ts`                 | One merged picture per habitat: covers, legs, ramps, cables, doors, screens.      |
| `habitat-ground.ts`               | What the builder can ask about the real ground, and the places it keeps open.     |
| `habitat-system.ts`               | Habitats in play: colliders, air, doors, things to use, power warnings, rest.     |
| `airlock.ts`                      | Two doors, a chamber and a pump. Never both doors under water.                    |
| `builder.ts`                      | The assembler in use: preview, building, taking apart.                            |
| `manta.ts`                        | How the Manta moves: steering, ballast, knocks, pressure. No scene or input.      |
| `fleet.ts`                        | Every vehicle that was built: modules, cargo, charge, hull, berth, saving.        |
| `vehicles.ts`                     | Vehicles in play: launching, boarding, piloting, docking, repairs, warnings.      |
| `manta-model.ts`, `-view`         | Hull, cabin and moving parts; one parked or piloted craft in the scene.           |
| `helm-screen.ts`                  | The console display, drawn only when a shown value changes.                       |
| `headlights.ts`, `bubbles.ts`     | Visible beams and motor wake.                                                     |
| `sounder.ts`                      | A pulse that draws depth contours over whatever it meets.                         |
| `survival.ts`                     | Warmth, wear, hunger and the three modes. Rules only, and the `survival` save.    |
| `survival-system.ts`              | Reads the world into those rules, warns, and brings a fallen explorer home.       |
| `field-bags.ts`                   | What Survival mode leaves where somebody fell.                                    |
| `vent-plume.ts`                   | Bubbles and cloud over a hot vent, moved by the graphics card.                    |
| `after-menu.ts`                   | Ends a pause only once no menu is open over it.                                   |
| `reserve.ts`                      | A charge that fills or drains on playtime.                                        |
| `forge.ts`                        | Builds props from simple solids and lofted sections; bakes interior light.        |
| `deposit-models.ts`               | One authored model per site kind.                                                 |

Add an item, recipe, site or sled in `content/`. `content.test.ts` checks that every icon and model
exists, that everything can be made from an empty pack, and that no site crowds a recorded place.
Equipment effects are multipliers in `ItemEffects`; `Expedition.loadout` combines what is worn and
the composition root passes it to the player, lamp and gathering systems.

`Deposits` works a site only while the interact key is held. The haul, its room in the pack and
the site's rest are settled together. Sites rest on playtime, so a pause does not refill them.

A blueprint recipe opens when `fragments` different plates that name it have been read. Which plates
were read is counted from the wrecks opened, so the two cannot disagree. More plates exist than any
blueprint needs, so no single sled is essential.

## Habitats

A module is content (`content/modules/`): what it costs, makes, uses, stores or grows. Its `shape`
names the entry in `habitat-shapes.ts`, `habitat-models.ts` and `habitat-solids.ts`. A module goes
in one of four sockets: `ground` (starts a habitat or joins one), `port` (joins an open side), `bay`
(a corner of a room) or `yard` (outside, within cable reach).

`Habitats.propose` answers for one aim at a time and always gives a reason in words when the answer
is no. `keepOpen` lists the finds, sites, sleds, passages and landing place that nothing may cover.
Building pays in one step from the pack and that habitat's lockers. Taking apart returns everything
that went in, and `Habitats.hold` refuses while somebody is inside, something is stored or fitted,
or the piece is the only way out.

Under water a room is an air pocket (`WorldService.addAirPocket`), so the player controller,
breathing, sound and colour follow from `sampleWater` alone. Air refills quickly with power and
slowly without. The airlock can be cranked by hand, so a flat battery never traps anybody.

## Vehicles

A vehicle is content (`content/vehicles/`): cost, blueprint, rated depth, speed, cell, cargo and
module bays. Its `craft` names the class, which owns the model and the handling. Items with `fits`
go in a bay, and their effects multiply or add as `VehicleEffects` says. Every module gives
something and costs something else.

`Fleet` keeps the rules without a scene and `Vehicles` puts them in play. While somebody pilots,
the craft moves a `vessel` body through the physics service and carries the player along
(`player/ride.ts`). The camera stays the pilot's own: the hull swings round after their eyes.

Nobody can be lost with a craft. Ballast needs no charge, wings charge at the surface, a hull that
gives way blows its own tanks and comes up slowly, and the air inside lasts throughout. Leaving is
always allowed, and a craft stays where it was left.

`engine:load` carries how far the motors can be heard. Lights, noise and speed are separate choices
so that wildlife can answer to each of them.

## Time

Solar arrays and a surfaced vehicle charge by `SkyService.daylight`, so a night has to be planned
for. A bunk rests until first light, until bad weather clears, or for a while, and says which
before it is used. `Expedition.pass` moves sites, benches, habitats and vehicles on by the same time.

## Survival

`feelsLike` turns surroundings into one number of degrees, and warmth, frost and the instruments
all follow it. Below 11° warmth drains, faster in water and slower in a lining; above it, warmth
comes back. `Survival.step` adds up everything doing harm and names the worst as `strain`. The
modes are one table of multipliers, `rules`, so a new danger needs no branch for each mode.

Warnings come in order: the world (frost, a plume, a gauge that appears), then a captioned sound,
then words, then harm. `SurvivalSystem` says each once on the way down and again only after a real
recovery. A vehicle keeps whoever is in it alive.

`collapse` pauses the game, asks the composition root to `bring` the explorer to the nearest
powered room or the survey craft, and passes the time that the mode says. Loading a save calls it
off. Worn equipment and supplies always stay with the explorer.

A deposit with `heatMetres` is a vent: it warms the water that far, scalds within 2 m, and shows a
plume and seethes well outside that.
