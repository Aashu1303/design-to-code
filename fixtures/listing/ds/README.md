# Listing sample design system

All ten components model Figma library components and are native. No composed pattern
is retained; the screens compose these components using layout primitives.

`figma.json` is a sample mapping in [mapping v1](../../../packages/compiler/src/figma/README.md).
Every `placeholder-*` component key and `#sample:0` property suffix is deliberately fake.
Replace them with published Figma library identifiers before importing real instances.
Props without Figma component-property equivalents (slots, icons, images and ratios) are
left unmapped. Named variants with text defaults use an empty variant-property map;
their resolved text props supply the component-property values.
