# Figma export plugin

Consumes the compiled IR and creates auto layout frames in a Figma design file. Native components are labelled placeholders; real library instances follow in DES-38.

## Export, build and load

From the repository root, using the pinned Node and pnpm versions:

```sh
pnpm install
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
pnpm --filter @dac/figma-plugin build
```

The CLI collects the same files as `dac check`, reports compiler diagnostics, and writes nothing on compile errors. The path defaults to `.`, and `-o` / `--output` defaults to `figma.bundle.json`. Export includes all profiles and the checked `ds/figma.json` mapping. Native components require mapping entries; the listing's `placeholder-*` keys work because this ticket creates placeholders without importing libraries.

In Figma desktop:

1. Open a design file. Choose **Plugins → Development → Import plugin from manifest…** and select `packages/figma-plugin/dist/plugin/manifest.json`.
2. Run **Design-as-Code** from Development. Choose the exported JSON file or paste it, then **Validate and list screens**. Alternatively load `packages/figma-plugin/fixtures/listing.bundle.json`.
3. Check the screens to create. Each screen exports once per matching target profile selected in the bundle. Screens without matching profiles are disabled.
4. Enter a page name and **Build selected screens**. An existing page of that name is loaded; otherwise a page is created. The plugin selects and zooms to the frames, then reports bound variable names and warnings.

The main thread independently validates the entire bundle and selected screens before creating nodes. Page names are trimmed; requests during a running build receive a busy response. A failed build removes the nodes it created and preserves existing content. No network access is needed. Rebuild after source edits and rerun the plugin. Distribution files are gitignored under `dist/plugin/`; TypeScript emits into the parent `dist/` so typechecking cannot overwrite the plugin.

## Layout and tokens

Each viewport frame uses profile dimensions in points/CSS pixels and safe-area padding (density does not scale coordinates). Stack/List are vertical and Row is horizontal. Gap, padding, start/center/end alignment, between justification, explicit hug/fill sizing, fixed size tokens, Space, List dividers and empty component references are supported. `align: stretch` follows preview behavior: explicit cross-axis `fill` stretches; default `hug` stays intrinsic. Scroll containers clip and set horizontal/vertical prototype overflow; `overflow: clip` only clips.

Tokens resolve from the IR, never from source files. Numeric values and px dimensions are used directly; rem uses 16 px. Colors use sRGB components or the token's hex fallback, with alpha. Screen backgrounds use `color.background`; dividers use `color.border` (otherwise translucent black). Placeholder `radius` and `background` token props set corner radius and fills. Text `color` props are ignored until native rendering is implemented.

Local variables match the canonical token path, either `spacing.md` or Figma-style `spacing/md`. FLOAT variables bind gap, padding, radius and dimensions; COLOR variables bind fills. Only compatible types bind. Missing variables use the token's **light** value. The completion message lists unique bound names. Imported variables already present in the local variable list can match; no remote variable keys are inferred or imported. See [Figma variable APIs](https://developers.figma.com/docs/plugins/working-with-variables/) and [auto layout sizing](https://developers.figma.com/docs/plugins/api/properties/nodes-layoutsizinghorizontal/).

## Bundle contract (version 1)

`Bundle`, `buildBundle`, `parseBundle`, and `listScreens` are exported from `@dac/figma-plugin`. The strict Zod schema also runs `ir.checkProject`.

```ts
import { buildBundle } from '@dac/figma-plugin';
const bundle = buildBundle(result.project, result.figmaMapping);
```

- `bundleVersion`: literal `"1"`, independent of the IR version.
- `ir`: complete project, including canonical profiles and resolved token values.
- `profiles`: nonempty unique list of profile names selected for export; defaults to all profiles. Frames use its intersection with screen targets.
- `figmaKeys`: component name → published key, derived from the checked mapping. Unknown components are rejected.
- `figmaMapping`: variant/property metadata. Generated bundles require every native component entry; optional only for compatibility with old scaffold bundles. Keys must agree with `figmaKeys`.

See the [mapping format](../compiler/src/figma/README.md). Regenerate the committed sample with `pnpm --filter @dac/figma-plugin sample`.

## Verification and known gaps

`pnpm --filter @dac/figma-plugin test` runs without Figma. An injected API records the compiled ListingDetail tree for all three profiles in `src/__snapshots__/frames.test.ts.snap`; focused tests check layout, token fallback/binding, and main-thread validation. `pnpm --filter @dac/figma-plugin build` bundles the development plugin. The desktop workflow above remains the manual smoke test.

- Native visuals, assets, typography tokens, and component-reference props inside native placeholders await DES-38. Labels and string props use Inter Regular. They do not predict library component dimensions. Element ids, component/variant names and placeholder status are stored in plugin data.
- Only default screen trees and separate screen variants export. Interactive states are not exported; state frames, prototype navigation and updating existing frames await later tickets. Repeated builds append another set of frames at the same positions.
- Scroll snapping has no direct auto layout equivalent and is reported as a warning. Scroll behavior requires constrained dimensions and overflowing children, as in preview. A container that hugs its scroll axis reports a warning because it cannot overflow on that axis.
- Non-sRGB colors without a hex fallback are reported as unsupported unless a matching variable can supply the color. No variable collections, modes, or remote variables are created. Existing variable modes control bound colors and dimensions.
- Older bundles without token values can bind matching local variables; missing numeric values otherwise use zero with a warning. Zero fixed dimensions use Figma's minimum positive size (0.01).
