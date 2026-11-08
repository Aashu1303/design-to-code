import { Bundle } from './index.js';
import { buildLibraryFrames, placeholderFont } from './frames.js';

figma.showUI(__html__, { width: 520, height: 640, themeColors: true });
let busy = false;
figma.ui.onmessage = async (message: unknown) => {
  if (busy) {
    figma.ui.postMessage({
      type: 'result',
      message: 'A build is already running. Try again when it finishes.',
    });
    return;
  }
  busy = true;
  try {
    if (
      !message ||
      typeof message !== 'object' ||
      !('type' in message) ||
      message.type !== 'build'
    )
      throw new Error('Unknown request.');
    const request = message as {
      bundle?: unknown;
      screens?: unknown;
      page?: unknown;
    };
    const bundle = Bundle.parse(request.bundle);
    if (
      !Array.isArray(request.screens) ||
      !request.screens.length ||
      !request.screens.every(
        (name: unknown) =>
          typeof name === 'string' &&
          bundle.ir.screens.some((s) => s.name === name),
      )
    )
      throw new Error('Select known screens.');
    if (typeof request.page !== 'string' || !request.page.trim())
      throw new Error('Give a page name.');
    const pageName = request.page.trim();
    await figma.loadFontAsync(placeholderFont);
    const variables = await figma.variables.getLocalVariablesAsync();
    let page = figma.root.children.find((p) => p.name === pageName);
    if (page) await page.loadAsync();
    else {
      page = figma.createPage();
      page.name = pageName;
    }
    await figma.setCurrentPageAsync(page);
    const report = await buildLibraryFrames(
      figma,
      page,
      bundle,
      request.screens as string[],
      variables,
    );
    figma.currentPage.selection = report.frames;
    if (report.frames.length)
      figma.viewport.scrollAndZoomIntoView(report.frames);
    figma.ui.postMessage({
      type: 'result',
      message: `Created ${report.frames.length} frames (${report.instances} instances, ${report.placeholders} placeholders). Bound variables: ${report.bound.join(', ') || 'none'}.${report.fallbacks.length ? `\n${report.fallbacks.map((f) => `${f.file}:${f.line}: ${f.id}: ${f.reason}`).join('\n')}` : ''}${report.warnings.length ? `\n${report.warnings.join('\n')}` : ''}`,
    });
  } catch (error) {
    figma.ui.postMessage({
      type: 'result',
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    busy = false;
  }
};
