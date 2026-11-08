import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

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
        name: z.string().describe('Screen name, e.g. ListingDetail'),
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

  // get_history (DES-31/32): register here once the semantic diff and history exist.

  return server;
}
