# 0004: Stack

- Status: accepted
- Date: 2026-11-01

## Decision

- TypeScript (strict) everywhere, pnpm workspaces, Vitest.
- Hand-written indentation-aware lexer and recursive-descent parser. No parser generator. Tree-sitter grammar later, for editor highlighting only.
- IR schema in Zod, exported to JSON Schema.
- Tokens in W3C Design Tokens format.
- Preview: React + Vite. Figma export: Figma Plugin API (the REST API can't create nodes). AI: MCP TypeScript SDK. Storage: plain git.

## Why

The design-tool ecosystem (Figma plugins, VS Code, MCP SDK, web preview) is JavaScript. One language for all packages keeps the IR types shared. The grammar is small enough that a hand-written parser gives better error messages than a generator.
