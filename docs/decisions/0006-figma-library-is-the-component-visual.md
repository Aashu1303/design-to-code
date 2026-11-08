# 0006: The Figma library supplies component visuals; the browser preview shows Figma renders

- Status: accepted
- Date: 2026-11-08
- Decided by: Aashutosh (lead proposal, approved)

## Decision

1. **Library components are `native`.** Every component that exists in the team's Figma library is declared `component Name native` with its props and variants only. The language never redraws a library component. `dac import-ds` (DES-22) generates exactly these declarations.
   Amendment: native components may declare parts; see [decision 0007](0007-actions-on-native-component-parts.md).
2. **Figma keys live beside the declarations, not in the syntax.** Import writes a generated mapping file in the DS (component and variant to Figma component key and variant properties, prop to Figma component property). The Figma export bundle (DES-36) reads its key map from it. No language change.
3. **Composed components are optional.** A composed component (a body written in the language) is only for a team pattern that does not exist in the Figma library. Teams can avoid them entirely.
4. **Figma export uses real instances.** The plugin creates instances of the library components by key and sets variant and component properties; layout primitives become auto layout frames bound to Figma variables (DES-37, DES-38). Figma is the true visual view.
5. **The browser preview shows Figma renders of native components.** For each native instance the preview places an image of the matching Figma component variant, rendered through the Figma API and cached with the DS; layout, spacing, devices, states and navigation stay live in the browser. Text and other component properties set on an instance may not appear exactly in the image; Figma export is the exact view.
6. **Code components come later**, only for teams that already have a code component library, as an optional preview source.

## Why

The human wants design to stay in Figma and the language to connect Figma's design references with structure, navigation and git history, not to re-code the visuals. Native components (decision 0005, item 2) already let a component's visual come from outside the language, so this needs no RFC: it decides where that visual comes from.

## Consequences

- The listing sample DS (`fixtures/listing/ds/components/`) must move library-like components to `native` and add a sample Figma mapping file.
- DES-22 generates native declarations plus the mapping file, not editable bodies.
- DES-24 changes from "render components from their definitions" to "render native components from Figma images"; composed components still expand from their bodies.
- Figma API access (a token and the library file) is needed for import and for preview images; the preview must work offline from the cache.
