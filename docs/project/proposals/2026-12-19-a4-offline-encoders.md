# Proposal: offline compression for generated art

- **Author:** Agent 4
- **Date:** 2026-12-19
- **Status:** accepted (D-021)
- **Affects:** A4 authoring tools only, A1 consumes standard GLBs and KTX2 files

## Problem

The cloud Blender exporter lacks its compression bridge. A1 needs meshopt and Basis
Universal samples. Three includes decoders, but its browser build cannot encode both.

## Proposal

Use the MIT meshoptimizer encoder already installed at 1.1.1 by the locked Three types.
Use the free Basis Universal CLI for offline sRGB textures (Apache-2.0 encoder, tested
with v1.15 from the basisu 1.16.3 distribution). Keep that executable outside the checkout.
Approve these authoring tools with this PR. No npm manifest changes. Revisit a direct
dev pin if the Three types stop installing meshoptimizer.

## Alternatives considered

glTF-Transform and KTX-Software cover a wider range of inputs. The current generator
only needs one opaque primitive and a separate colour atlas. A small encoder and a single
external command keep installation and review limited to those needs.

## Impact

- Only A4 runs generation. Tests and consumers need no separate CLI install.
- No game bundle, contract, runtime or save changes. Mesh decoding stays with A1.
- If rejected, hold the tool PR and retain the source recipes until an encoder is agreed.

## Decision

Accepted by the coordinator on 2026-12-19 as D-021. Both conditions (a pinned, checksummed install script and recorded versions) were met before the tool PR merged; the coordinator re-verified the release checksums.
