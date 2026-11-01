@AGENTS.md

## Claude Code specifics

- In the first Herdr terminal you are the **lead**. Use the `herdr-lead` skill for delegating to other panes. Its source is `.agents/skills/herdr-lead/`; the first session copies it to `.claude/skills/`.
- If you were started by another agent (your first message says you're a worker), you are a **worker**: do only the brief, write the handoff file, report with `hc send`, and stop.
- First session on a fresh clone: follow `docs/handoff.md` → "First session".
- The Linear MCP is useful for reading tickets and posting handoff summaries. If it isn't connected, ask the human to paste ticket text.
