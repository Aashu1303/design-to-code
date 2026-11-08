# Figma mapping v1

A project may include one `figma.json` beside its DS declarations. Compilation validates
it with the exported `FigmaMapping` Zod schema and exposes it as `CompileResult.figmaMapping`.
Projects without a mapping can still compile for consumers other than Figma. Once a mapping
is present, every native component (including native specialisations) needs an entry.
Malformed JSON, schema failures, duplicate mapping files, unknown component/variant/prop
names and missing native entries produce DAC052. Missing entries point at the native
component declaration; other errors point at the offending JSON key or syntax failure.

```json
{
  "version": "1",
  "components": {
    "Button": {
      "key": "published-component-or-component-set-key",
      "variants": {
        "primary": { "properties": { "Tone": "Primary" } }
      },
      "props": {
        "label": { "name": "Label#12:3", "kind": "text" },
        "tone": { "name": "Tone", "kind": "variant" }
      }
    }
  }
}
```

`key` is the published Figma component or component set key. Each DAC variant maps to
Figma variant property names and string values. Each mapped DAC prop uses Figma's exact
component property name (including its generated suffix where applicable) and one of
`text`, `boolean`, `instance swap`, or `variant`. Prop and variant mappings may be partial:
slots, asset collections and renderer-only properties need no invented Figma property.
The loader checks names against resolved declarations, including inherited props and variants;
it does not contact Figma to validate remote keys, property names or property types.

`buildBundle(project, mapping)` derives `figmaKeys` from these entries. The bundle also
preserves the mapping as `figmaMapping` for variant/property application by future exporters.
The listing sample uses deliberately fake `placeholder-*` keys; replace them with published
library keys before importing instances. No real Figma library or API access is required.

Optional component-level `slot: "Content"` names a unique descendant layer that receives
DAC children. It requires a declared slot prop (otherwise DAC052); omission emits no
warning and the exporter preserves children in a marked placeholder. Editable Figma
slot layers preserve the library instance. Ordinary frame layers produce a marked placeholder with a reason to make the layer a
Figma slot in the library; the exporter never detaches instances. Missing, ambiguous or non-frame layers and rejected
placement produce a marked placeholder with a reason. The mapping does not validate
remote layer names until export.

Optional prop-level `path` targets the layer name of an exposed nested instance,
using `instance.exposedInstances`. The exporter applies the main instance's properties
first, then resolves exactly one exposed instance with that name and sets its properties.
All four property kinds work with `path`. Missing or duplicate names skip that path. Unresolvable nested properties are also skipped.
The library instance and applied main properties are retained; `dacGap` plugin data
records the reasons for the actual fidelity report as property gaps. A mapping-only forecast counts these props as covered, but cannot
verify exposed layers until export. `path` is a single layer name, not a slash-separated route.

Optional `values` translates DAC values to Figma strings for `variant` and `instance swap`
props only. Unlisted values pass through unchanged. Variant Bool values become the strings
`"true"` and `"false"` before lookup, so these can also be map keys. Instance swaps accept
string keys, enum identifiers and icon/image asset names; the translated value must be a
published component or component-set key, which is imported and resolved to a node id.
Empty paths, empty map keys or values, and `values` on text/boolean props produce DAC052.
These additions keep mapping `version: "1"`.

Rasoi examples (inside the relevant component's `props`):

```json
{
  "confirmLabel": {
    "name": "Label#10:0",
    "kind": "text",
    "path": "Confirm button"
  },
  "cancelLabel": {
    "name": "Label#10:0",
    "kind": "text",
    "path": "Cancel button"
  },
  "expiryLabel": {
    "name": "Label#10:19",
    "kind": "text",
    "path": "ExpiryChip"
  },
  "amount": { "name": "Amount#124:3", "kind": "text", "path": "AmountText" },
  "tone": { "name": "Tone", "kind": "variant", "path": "AmountText" },
  "freshness": {
    "name": "Freshness",
    "kind": "variant",
    "values": { "useSoon": "Use soon" }
  },
  "icon": {
    "name": "Icon#124:99",
    "kind": "instance swap",
    "values": { "add": "published-add-icon-key" }
  },
  "selected": { "name": "Selected", "kind": "variant" }
}
```

Nested variant changes can introduce fonts absent from the imported main tree. Those fonts
are not preloaded yet; a later text write may fail. Publish variants using the same fonts
or ensure those fonts are present in the main tree before exporting.

Value-map keys must match the declared prop type: Bool literals, known enum values,
or icon/image names used in DS defaults or variants. Text props accept arbitrary keys.
Invalid keys produce DAC052.

## Native parts (IR 0.3)

A component may include `"parts": { "confirm": { "path": ["actions", "Confirm button"] } }`. Keys must name declared native parts (DAC052); paths contain one or more exact child-name segments relative to the final instance. Every segment must resolve uniquely. Missing mappings are permitted when compiling; an authored part action without a resolvable target becomes an export interaction gap. Paths resolve after prop/variant overrides. Part mappings participate in frame content hashes.
