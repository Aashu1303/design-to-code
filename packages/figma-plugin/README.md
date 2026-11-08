# Figma export plugin

Consumes the compiled IR and creates auto layout frames in a Figma design file. Mapped native components become instances of published Figma library components. Failures become labelled `unmapped` placeholders.

## Export, build and load

From the repository root, using the pinned Node and pnpm versions:

```sh
pnpm install
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
pnpm --filter @dac/figma-plugin build
```

The CLI collects the same files as `dac check`, reports compiler diagnostics, and writes nothing on compile errors. The path defaults to `.`, and `-o` / `--output` defaults to `figma.bundle.json`. Export includes all profiles and the checked `ds/figma.json` mapping. Missing native mapping entries are included as forecast placeholders. The listing's `placeholder-*` keys are deliberately unpublished; replace them with real library keys to see instances. Otherwise export succeeds with placeholders and import-failure reasons.

In Figma desktop:

1. Open a design file. Choose **Plugins → Development → Import plugin from manifest…** and select `packages/figma-plugin/dist/plugin/manifest.json`.
2. Run **Design-as-Code** from Development. Choose the exported JSON file or paste it, then **Validate and list screens**. Alternatively load `packages/figma-plugin/fixtures/listing.bundle.json`.
3. Check the screens to create. Each screen exports once per matching target profile selected in the bundle. Screens without matching profiles are disabled.
4. Enter a page name and **Build selected screens**. An existing page of that name is loaded; otherwise a page is created. The plugin selects and zooms to the frames, then reports instance/placeholder counts, each fallback with source file:line and reason, bound variable names and warnings.

The main thread independently validates the entire bundle and selected screens before creating nodes. Page names are trimmed; requests during a running build receive a busy response. A failed build removes the nodes it created and preserves existing content. Published library imports require Figma access to the library; failed imports are cached for the run and become placeholders. No external HTTP requests or credentials are used by the plugin. Rebuild after source edits and rerun the plugin. Distribution files are gitignored under `dist/plugin/`; TypeScript emits into the parent `dist/` so typechecking cannot overwrite the plugin.

## Layout and tokens

Each viewport frame uses profile dimensions in points/CSS pixels and safe-area padding (density does not scale coordinates). Stack/List are vertical and Row is horizontal. Gap, padding, start/center/end alignment, between justification, explicit hug/fill sizing, fixed size tokens, Space, List dividers and empty component references are supported. `align: stretch` follows preview behavior: explicit cross-axis `fill` stretches; default `hug` stays intrinsic. Scroll containers clip and set horizontal/vertical prototype overflow; `overflow: clip` only clips.

Tokens resolve from the IR, never from source files. Numeric values and px dimensions are used directly; rem uses 16 px. Colors use sRGB components or the token's hex fallback, with alpha. Screen backgrounds use `color.background`; dividers use `color.border` (otherwise translucent black). Placeholder `radius` and `background` token props set corner radius and fills. Unmapped native visual props (including text color) remain library defaults and are listed as mapping gaps.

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
- `figmaMapping`: variant/property metadata. The CLI/buildBundle require every native component entry. Imported bundles may omit entries so those elements can fall back; metadata is optional for compatibility with old scaffold bundles. Present keys must agree with `figmaKeys`.

See the [mapping format](../compiler/src/figma/README.md). Regenerate the committed sample with `pnpm --filter @dac/figma-plugin sample`.

## Use a real library

1. Publish the components in a library your Figma account can access. Copy each component or component-set key (the key is the published API key, not the file key or node id).
2. In a copy of `fixtures/listing/ds/figma.json`, replace each `placeholder-*` key with that key. A component key can refer to an individual variant; a set key selects from the entire set. Partial selections preserve unspecified default-variant properties where a matching combination exists. With no mapped variant values, the component itself or the set's default variant is used.
3. Set `variants.<dac variant>.properties` to the library's exact variant property names and values. Map DS props to `text`, `boolean`, `variant`, or `instance swap` properties. For TEXT/BOOLEAN/INSTANCE_SWAP, either copy the full `Name#id` from Figma or use a unique base name. Exact matches win; otherwise a unique matching base name and property type are required. Stale suffixes can resolve by base name; ambiguous matches fall back.
4. For components with children, make the destination layer a **Figma slot** in the library and set mapping `slot` to its unique layer name. Sheet and NavBar use `Content`. Ordinary frames cannot receive children inside an instance; they produce a marked placeholder. The mapping supports one slot per component; separate leading/trailing regions need a different library structure.
5. Re-export the bundle with `dac export figma`, rebuild the plugin, and run the desktop workflow above. Change a Button's variant, export again, and inspect the new instance's variant in Figma. Use **Export whole flow** (below) to re-export without duplicating frames.

The plugin skips imports for slot parents without placement mappings, then tries the component import API and the set import API for each distinct required key; successes and failures are cached for one build. Set variants are selected by combined mapped variant properties and prop values, preferring the default variant and its unspecified properties. Component-key imports use `setProperties` to switch variants without relying on a remote parent set. Before overrides, all TEXT-layer fonts on imported components/sets are loaded once per run, skipping mixed font names. Font-loading failures are reported as fallbacks. Variant props accept strings, enums, or token names (`typography.title` maps to `title`, matching the sample Style variants). Library fills, text layers, padding and other visuals stay under the library's control. Instances retain the library component’s sizing on each axis unless the IR supplies `fill` or a fixed token dimension. Those overrides apply after appending to auto layout and preserve the other axis.

An instance-swap prop accepts a string containing a published component/set key, or a component reference whose own mapping supplies its key and variant. The imported target's node id is passed to Figma `setProperties`; a published key is never passed as a node id. Nested reference text/boolean/swap overrides and slots cannot be expressed through INSTANCE_SWAP and are reported as a fallback. A component-reference swap requiring another variant needs a component-set key (or the exact variant key); unavailable sibling lookup produces a fallback instead of the wrong swapped variant. Icon/image asset names cannot resolve to library keys with today's mapping.

Unmapped components, failed imports, missing mapped variants, invalid mapped property values, ambiguous/missing component properties, and instance sizing failures produce placeholders with `dacStatus=unmapped`. The report includes every occurrence (including repeated profiles), element id, source file:line and reason. Instances keep `dacId`, `dacComponent`, and `dacVariant`. DS props absent from the mapping retain the library default and are separately listed as gaps; add mappings to export those values.

See the Figma APIs for [component properties](https://developers.figma.com/docs/plugins/working-with-component-properties/), [component sets](https://developers.figma.com/docs/plugins/api/ComponentSetNode/) and [library imports](https://developers.figma.com/docs/plugins/api/figma/).

## Whole flow with prototype links

**Export whole flow with prototype links** (or `buildFlow` in `src/flow.ts`) puts every screen on the page as one clickable prototype.

- **Frames.** One frame per screen, screen variant and named state, for each profile the screen targets: `ListingDetail · ios/iphone-15` and `ListingDetail / saved · ios/iphone-15`. Each profile is a row; columns run left to right by navigation order: the start screen, then screens reached by `go` (breadth first), with a screen's states right after it. Screens nothing links to come last.
- **Start screen.** The optional start field, otherwise the first screen no `go` targets (`ListingList` in the sample). It becomes a Figma flow starting point per profile, named `ListingList · <profile>`; starting points for other flows on the page are kept.
- **Links.** Set on the node of the element that has the interaction (library instance or frame):

  | Source                       | Figma reaction                                                                         |
  | ---------------------------- | -------------------------------------------------------------------------------------- |
  | `on tap`                     | `ON_CLICK`                                                                             |
  | `on longpress`               | `ON_PRESS` ("While pressing"), the closest Figma trigger; there is no timed long press |
  | `go X`                       | `NAVIGATE` to X's frame                                                                |
  | `go X as sheet` / `as modal` | `OVERLAY` to X's frame                                                                 |
  | `back`                       | `BACK` (closes an overlay too)                                                         |
  | `state s`                    | `NAVIGATE` to the `Screen / s` frame (`state default`: the screen's own frame)         |

- **Overlay position (one-time manual step).** Figma keeps this on the destination frame (sheet: Bottom center, modal: Center), and the Plugin API has no setter for it (`overlayPositionType` is read-only). The plugin never writes it. After export the result lists every sheet/modal destination still not at the wanted position: set **Overlay position** in Figma's Prototype panel once. Frames are updated in place, so the setting survives re-export. A frame opened as both sheet and modal is listed twice; Figma keeps one position per frame. Sheet frames are full viewport frames, so a sheet covers the whole base screen until the DS gives sheets their own height.
- **`state s` uses `NAVIGATE`**, as the language brief says. In Figma that adds a history entry and closes any open overlay, so toggling a state from inside an overlay leaves it, and `back` can revisit an earlier state. `SWAP` would avoid both but is a product decision, not made here.
- **Re-export updates in place.** Flow frames carry plugin data `dacFlow`, `dacScreen`, `dacState`, `dacProfile` and a `dacHash` of what the frame depends on: its resolved tree, profile, the tokens it references (plus `color.background`/`color.border`) and the mappings of the native components it uses. Editing one screen, one mapping or one token rebuilds only the frames that use it; adding an unused token touches nothing. Unchanged frames get no new nodes and no link writes (reactions compare by meaning, so Figma's read-back with the legacy `action` next to `actions` is not a change). Changed frames keep their node and position and swap contents only after the new tree built; new frames go after the row's existing ones. Reactions the library puts on an instance are left alone unless the DAC source gives that element a link (plugin data `dacReactions`). Frames of screens, states or profiles that no longer exist are removed and listed. Frames without `dacFlow` (your own notes) are never touched; a duplicated flow frame is left alone with a warning. Library changes that don't show in the bundle (a republished component) need `force: true` in `buildFlow`.
- A link whose destination is not exported for that profile (the screen doesn't target it) is skipped with a warning.

### Play the listing flow

1. Build the plugin and export the whole listing (`pnpm exec dac export figma fixtures/listing -o listing.bundle.json`; the committed sample bundle has no `ListingList`), then run **Export whole flow with prototype links** on a page.
2. Select any `ListingList` frame and click **Present** (play) in the top right, or press `Cmd/Ctrl+Alt+Enter`. Presenting without a selection starts at the first flow starting point.
3. Tap a listing row: `ListingDetail` (the third row opens `ListingDetail.empty`). Tap the favourite control to switch to `ListingDetail / saved`, and back with its `state default` link. Tap the contact button: `ContactSheet` opens as an overlay; **Send message** or **Cancel** goes `back`.
4. With placeholder library keys, rows are labelled placeholder frames and the same links apply, since links sit on the element nodes either way.

## Verification and known gaps

`pnpm --filter @dac/figma-plugin test` runs without Figma. An injected API records the compiled ListingDetail tree for all three profiles in `src/__snapshots__/frames.test.ts.snap`; focused tests check layout, token fallback/binding, and main-thread validation. The fake library models component sets, variants, suffixed component properties, property type/value validation, instance swaps and import failures. The complete compiled listing flow reaches at least 90% instances when all sample keys resolve; Sheet and NavBar retain their instances with children in editable slots. `pnpm --filter @dac/figma-plugin build` bundles the development plugin. The desktop workflow above remains the manual smoke test.

- Component mapping `slot: "Content"` targets a unique named descendant Figma slot (`SLOT` node). Sheet and NavBar use this in the sample. Editable slots keep the instance linked. Ordinary frame targets produce a marked placeholder with the reason to make the layer a Figma slot in the library. The exporter never detaches instances; these fallbacks count as placeholders. Existing slot content is preserved, with DAC children appended in source order. Children are built and sized before placement. Missing/ambiguous layers, wrong types and rejected placement remove intermediate output and use the marked placeholder with a reason. Missing slot mappings silently retain the existing fallback behavior. See [Figma slot APIs](https://developers.figma.com/docs/plugins/working-with-component-properties/#use-component-properties-in-instances). Typography/assets and other props need an explicit suitable Figma property mapping; absent mappings are reported as gaps. Placeholder labels use Inter Regular and do not predict library dimensions.
- **Build selected screens** still exports default trees only and appends another set of frames on every run; use the flow export for states, prototype links and in-place updates.
- Scroll snapping has no direct auto layout equivalent and is reported as a warning. Scroll behavior requires constrained dimensions and overflowing children, as in preview. A container that hugs its scroll axis reports a warning because it cannot overflow on that axis.
- Non-sRGB colors without a hex fallback are reported as unsupported unless a matching variable can supply the color. No variable collections, modes, or remote variables are created. Existing variable modes control bound colors and dimensions.
- Older bundles without token values can bind matching local variables; missing numeric values otherwise use zero with a warning. Zero fixed dimensions use Figma's minimum positive size (0.01).


## Fidelity report

Both export buttons show an **Actual fidelity** headline with PASS/FAIL against
90%, native/composed/primitive totals, a per-screen table, and every unmapped
element or property gap. Click a source `file:line` button to copy it; Figma does
not open editor links. **Copy report as Markdown** copies the headline, totals,
table and source-located gaps. Clipboard failure is shown on the button.

The shared report uses `instances / (instances + placeholders)` for component
share, excluding primitives and implementation layers (safe-area frames, dividers,
placeholder text, library internals). Composed components are auto layout frames
and count as placeholders, alongside their expanded children. No components gives
N/A rather than a passing score. Repeated profiles/states count once per occurrence;
component-reference props count only when rendered as an empty List's fallback,
not when used as instance-swap metadata. Flow results include unchanged frames,
read from the actual nodes; runtime fallback reasons are kept on placeholder nodes.

Unmapped visual props retain library defaults on a linked instance. They appear
under **Property gaps** and do not reduce instance share in either actual or
forecast reports. Missing key/variant/slot mappings predict placeholders; runtime
import, unresolved-property and slot-placement failures produce actual
placeholders. Entries use `kind: "blocking"` or `kind: "property-gap"` in the shared
JSON report. The UI and Markdown (including CLI text) group repeated entries by
`file:line` within each kind, preserving occurrence counts and element/context
details. The JSON keeps every state/profile occurrence for tools.

The CLI's mapping-only **forecast** includes all named states and profiles, like
Export whole flow; Build selected screens includes only selected default-screen
trees. The listing forecasts 138/138 library instances (100%), matching the fake
API export, with 42 property-gap occurrences at seven source locations. Actual
property names, variant combinations, fonts, import availability and slot
editability still require Figma verification. Sample keys are unpublished:
fake-library success does not verify real Figma fidelity.
