# tree-sitter-dac

Tree-sitter grammar for `.dac` files, used by the Zed extension (`packages/zed`). `src/scanner.c` emits NEWLINE, INDENT and DEDENT for the two-space indentation.

```sh
pnpm --filter tree-sitter-dac generate   # regenerate src/parser.c (commit the result)
pnpm --filter tree-sitter-dac test       # corpus + every listing/Rasoi file parses clean
```

## Leniency

The grammar exists for highlighting and structure, not validation. The compiler and `dac-lsp` stay authoritative. It accepts some things the spec (sections 2 and 10) forbids:

- A header split across lines (`screen` then `A` on the next line) and a list continued across lines, because newlines are global extras.
- Odd or deeper-than-one-level indentation jumps.
- Reserved names where a name is expected.

Tabs in indentation, unterminated strings and missing values still produce ERROR or MISSING nodes.
