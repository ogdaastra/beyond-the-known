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
