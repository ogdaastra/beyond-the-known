# Asset credits

Only self-made work and CC0 assets belong in this folder. The original modular kit
uses hand-authored profiles and vertex colours. It contains no imported meshes,
images or textures. The [kit notes](models/modular/README.md) describe generation
and [the pipeline](../tools/asset-pipeline/README.md) records tool versions.

| Asset                                    | Source                           | Author | Licence   |
| ---------------------------------------- | -------------------------------- | ------ | --------- |
| `models/modular/*.glb`                   | tools/asset-pipeline/kit.ts      | A4     | Self-made |
| `models/placeholder/chime-shell.glb`     | tools/asset-pipeline/wildlife.ts | A4     | Self-made |
| `models/placeholder/chime-shell-far.glb` | tools/asset-pipeline/wildlife.ts | A4     | Self-made |
| `models/placeholder/basin.glb`           | tools/asset-pipeline/basin.ts    | A4     | Self-made |

## Recording a new asset

Use one row per file, with its exact path relative to this folder in backticks.
Include audio and shader files. For Self-made work, specify a repository source path
or describe how the author created it. For CC0, give the original HTTPS source page
that identifies the work and its CC0 dedication. Record the credited author in both
cases. Reviewers must verify that the source actually covers the work.

The kit row covers only outputs listed in the generator. CI rebuilds each in memory
and compares bytes. Other wildcards are invalid. The credit check runs with
`npm run check` or separately with `npm test -- tools/asset-pipeline/credits.test.ts`.
Use `npm run validate:assets` for formats, naming and size limits.

## Equipment

| Asset                  | Source                        | Author | Licence   |
| ---------------------- | ----------------------------- | ------ | --------- |
| `models/field-kit.glb` | tools/asset-pipeline/field.ts | A4     | Self-made |
