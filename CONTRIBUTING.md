# Contributing to Design-as-Code (`dac`)

Thank you for your interest in contributing to Design-as-Code! Before opening an issue or pull request, please read [`AGENTS.md`](AGENTS.md), [`docs/plan.md`](docs/plan.md), and [`docs/spec.md`](docs/spec.md).

## Non-Negotiable Language Rules

1. **No logic in the language, ever.** Do not propose loops, conditionals, variables, expressions, or data binding. Interactions only move between screens and states (`go`, `back`, `state`, `as sheet|modal`). See [`docs/decisions/0002-no-logic.md`](docs/decisions/0002-no-logic.md).
2. **Nothing outside the design system compiles.** Every element is a declared DS component or a layout primitive (`Stack`, `Row`, `List`, `Space`).
3. **Named properties only, 2-space indentation, properties before children.**
4. **The JSON IR is the contract.** Preview, diff, MCP, LSP, and Figma export read the compiled IR—never raw source text.
5. **Architectural changes require an RFC first.** To propose a change to the language grammar, IR contract, or anything in [`docs/decisions/`](docs/decisions/), open an issue or RFC discussion before writing implementation code.

## Development Setup

Use the Node.js version specified in [`.nvmrc`](.nvmrc) (`26.13.x`) and the `pnpm` version pinned in [`package.json`](package.json) (`12.16.1`):

```sh
pnpm install
pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
```

## Pull Request Checklist

- All existing and new tests pass (`pnpm test`).
- Every new compiler diagnostic code (`DACxxx`) is documented in [`docs/errors.md`](docs/errors.md) and covered by a failing fixture test.
- Zero ESLint warnings (`pnpm lint`), clean TypeScript build (`pnpm typecheck`), and canonical Prettier formatting (`pnpm format:check`).
- Commit history stays linear and descriptive.

## License

By contributing to this repository, you agree that your contributions will be licensed under the [MIT License](LICENSE).
