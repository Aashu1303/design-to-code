# Figma plugin scaffold

One-way IR consumer: validates a bundle and lists screens for export. It does not create nodes, import libraries, or sync Figma edits back to source.

## Build and load locally

From the repository root, install with the pinned pnpm and Node versions, then run:

```sh
pnpm install
pnpm --filter @dac/figma-plugin build
```

In Figma desktop, open a design file. Choose **Plugins → Development → Import plugin from manifest…**, and select `packages/figma-plugin/dist/plugin/manifest.json`. Run **Design-as-Code** from Development. Choose `packages/figma-plugin/fixtures/listing.bundle.json`, or paste its JSON, then validate. The UI shows errors with field paths or screens with targets and selected profile viewport sizes. No network access is needed.

Rebuild after edits and rerun the development plugin. The build bundles both browser scripts and copies the manifest and UI into `dist/plugin/`; generated files are gitignored. TypeScript emits into the parent `dist/` so running typecheck cannot replace the plugin bundle. The source manifest uses paths relative to that distribution folder.

## Bundle contract (version 1)

`Bundle`, `buildBundle`, `parseBundle`, and `listScreens` are exported from `@dac/figma-plugin`. `Bundle` is a strict Zod schema; validation includes `ir.checkProject` from `@dac/compiler`.

```ts
import { buildBundle } from '@dac/figma-plugin';

const bundle = buildBundle(result.project, result.figmaMapping);
const json = JSON.stringify(bundle, null, 2);
```

The future CLI can call this builder directly with a compiled IR project and its checked DS mapping. The returned shape is:

- `bundleVersion`: literal `"1"`, independent of the IR's version.
- `ir`: a complete IR project, including its canonical profile definitions.
- `profiles`: a nonempty, unique list of IR profile names selected for export; defaults to all project profiles. A screen matches the intersection of this list and its targets. Screens with no matches remain visible and are labelled accordingly.
- `figmaKeys`: DS component name → opaque nonempty published Figma component key. Unknown names are rejected. Derived from the DS mapping by the builder; native entries are required for generated bundles.

- `figmaMapping`: the checked DS mapping, including variant and property metadata. Optional only for compatibility with older scaffold bundles. Keys must agree with `figmaKeys`.

Profile names select export scope without duplicating the IR's profile definitions. The sample carries explicitly fake `placeholder-*` library keys.

Regenerate the committed sample from `fixtures/listing/ir/ListingDetail.ir.json`:

```sh
pnpm --filter @dac/figma-plugin sample
```

Pure logic tests run with `pnpm --filter @dac/figma-plugin test`. They require no Figma runtime. The UI treats bundle contents as text when rendering.

Future export work will need token/asset payloads or resolvers, published component mappings, and decisions about state export. The current IR carries token and asset references rather than their resolved visual payloads.

## Design system mapping

`buildBundle(project, mapping, profiles?)` accepts the compiler's checked
`CompileResult.figmaMapping` (see [mapping format](../compiler/src/figma/README.md)).
It derives `figmaKeys` from each entry's key and preserves `figmaMapping` in the bundle
for variant and property application. The sample command reads `fixtures/listing/ds/figma.json`;
its `placeholder-*` keys are fake, pending a published library. Older scaffold bundles
without mapping metadata still parse; generated bundles require every native component key.
