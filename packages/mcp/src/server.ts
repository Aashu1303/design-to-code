import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { GitError, Repo, screenHistory } from '@dac/history';

import {
  diagnosticsJson,
  getComponent,
  getScreen,
  listComponents,
  listScreens,
  listTokens,
} from './describe.js';
import { projectPath, Workspace } from './project.js';
import type { Snapshot } from './project.js';
import { applyEdit, saveSource } from './write.js';
import type { WriteResult } from './write.js';

const text = (value: unknown): CallToolResult => ({
  content: [
    {
      type: 'text',
      text: typeof value === 'string' ? value : JSON.stringify(value),
    },
  ],
});
const fail = (value: unknown): CallToolResult => ({
  ...text(value),
  isError: true,
});

const written = (r: WriteResult): CallToolResult =>
  r.ok
    ? text({ file: r.file, source: r.source, hash: r.hash, summary: r.summary })
    : fail({ error: r.error, diagnostics: r.diagnostics });

export function createServer(root: string): McpServer {
  const workspace = new Workspace(root);
  const server = new McpServer({ name: 'dac', version: '0.0.0' });

  /** Runs `use` on a project that compiled; otherwise returns the diagnostics as a tool error. */
  const tool =
    <A>(
      use: (
        project: NonNullable<Snapshot['result']['project']>,
        snapshot: Snapshot,
        args: A,
      ) => CallToolResult,
    ) =>
    (args: A): CallToolResult => {
      try {
        const snapshot = workspace.load();
        const { project, diagnostics } = snapshot.result;
        if (!project || diagnostics.some((d) => d.severity === 'error'))
          return fail({
            error: 'The project does not compile.',
            ...diagnosticsJson(diagnostics, snapshot.files.length),
          });
        return use(project, snapshot, args);
      } catch (error) {
        return fail({ error: String(error) });
      }
    };

  server.registerTool(
    'list_components',
    {
      description:
        'List design-system components: name, native or composed, variants and a one-line props summary.',
    },
    tool((project) => text(listComponents(project))),
  );

  server.registerTool(
    'get_component',
    {
      description:
        'One component in full: props with types and defaults, variants, slot and Figma mapping summary.',
      inputSchema: { name: z.string().describe('Component name, e.g. Button') },
    },
    tool((project, { result }, { name }: { name: string }) => {
      const found = getComponent(project, result.figmaMapping, name);
      return found ? text(found) : fail({ error: `No component ${name}.` });
    }),
  );

  server.registerTool(
    'list_screens',
    {
      description: 'List screens: name, target profiles, states and variants.',
    },
    tool((project) => text(listScreens(project))),
  );

  server.registerTool(
    'get_screen',
    {
      description:
        'A screen as formatted source plus a compact description of only the components it uses.',
      inputSchema: {
        name: z
          .string()
          .describe(
            'Screen name, e.g. ListingDetail or a variant such as ListingDetail.empty',
          ),
      },
    },
    tool((project, { files }, { name }: { name: string }) => {
      const found = getScreen(project, files, name);
      if (!found) return fail({ error: `No screen ${name}.` });
      return text(
        `${found.file}\ntargets: ${found.targets.join(', ')}\n\n${found.source}\ncomponents used:\n${found.components.join('\n')}`,
      );
    }),
  );

  server.registerTool(
    'list_tokens',
    {
      description:
        'Design tokens by category with light and dark values (one value when both match).',
      inputSchema: {
        category: z
          .string()
          .optional()
          .describe('Only this category, e.g. color or spacing'),
      },
    },
    tool((project, _s, { category }: { category?: string | undefined }) =>
      text(listTokens(project, category)),
    ),
  );

  server.registerTool(
    'validate',
    {
      description:
        'Compile a proposed source for a file in the project without writing it. Returns diagnostics in the `dac check --json` shape.',
      inputSchema: {
        file: z
          .string()
          .describe(
            'Project-relative path, e.g. screens/ListingDetail.dac (new or existing)',
          ),
        source: z.string().describe('Full proposed file contents'),
      },
    },
    ({ file, source }): CallToolResult => {
      try {
        const path = projectPath(root, file);
        if (!path)
          return fail({
            error: `${file} must be a .dac or .json path inside the project.`,
          });
        const { files, result } = workspace.with({ path, source });
        return text(diagnosticsJson(result.diagnostics, files.length));
      } catch (error) {
        return fail({ error: String(error) });
      }
    },
  );

  const expectedHash = z
    .string()
    .optional()
    .describe(
      'sha256 of the file you last read (returned by a previous write). The write is rejected if the file has changed since.',
    );

  server.registerTool(
    'update_screen',
    {
      description:
        'Replace a whole .dac file (or create a new one, e.g. a screen variant) under screens/ or ds/. The whole project is compiled with your text first; the file is formatted and saved only if there are no errors, otherwise diagnostics are returned and nothing changes.',
      inputSchema: {
        file: z
          .string()
          .describe('Project-relative path, e.g. screens/ListingDetailB.dac'),
        source: z.string().describe('Full new file contents'),
        expectedHash,
      },
    },
    ({ file, source, expectedHash }): CallToolResult => {
      try {
        return written(saveSource(workspace, file, source, expectedHash));
      } catch (error) {
        return fail({ error: String(error) });
      }
    },
  );

  server.registerTool(
    'apply_edit',
    {
      description:
        'Replace exact text in an existing .dac file. oldText must match exactly once (include indentation). Same validate-before-save rules as update_screen.',
      inputSchema: {
        file: z.string().describe('Project-relative path of an existing file'),
        oldText: z.string().describe('Exact text to replace; must occur once'),
        newText: z.string().describe('Replacement text'),
        expectedHash,
      },
    },
    ({ file, oldText, newText, expectedHash }): CallToolResult => {
      try {
        return written(
          applyEdit(workspace, file, oldText, newText, expectedHash),
        );
      } catch (error) {
        return fail({ error: String(error) });
      }
    },
  );

  server.registerTool(
    'get_history',
    {
      description:
        'Recent design changes to a screen, newest first: commits whose semantic diff touched it (a design-system change that alters the screen counts), each with date, author, subject and up to three summary lines. Reads git history only; the project must be inside a git repository.',
      inputSchema: {
        screen: z
          .string()
          .regex(/^[A-Z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)?$/)
          .describe(
            'Screen name, e.g. ListingDetail or a variant such as ListingDetail.empty',
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe('Most commits to return (default 10)'),
      },
    },
    ({ screen, limit }: { screen: string; limit?: number | undefined }) => {
      try {
        const entries = screenHistory(new Repo(root), screen, limit ?? 10);
        return text({
          screen,
          commits: entries.map((e) => ({
            commit: e.short,
            date: e.date,
            author: e.author,
            subject: e.subject,
            ...(e.compiles ? {} : { compiles: false }),
            changes: e.summary,
          })),
        });
      } catch (error) {
        return fail({
          error: error instanceof GitError ? error.message : String(error),
        });
      }
    },
  );

  return server;
}
