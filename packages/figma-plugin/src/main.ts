import { Bundle } from './index.js';
import { buildLibraryFrames, placeholderFont } from './frames.js';
import { buildFlow, overlayTodo } from './flow.js';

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
      (message.type !== 'build' && message.type !== 'flow')
    )
      throw new Error('Unknown request.');
    const request = message as {
      bundle?: unknown;
      screens?: unknown;
      page?: unknown;
      start?: unknown;
    };
    const bundle = Bundle.parse(request.bundle);
    const flow = message.type === 'flow';
    if (
      !flow &&
      (!Array.isArray(request.screens) ||
        !request.screens.length ||
        !request.screens.every(
          (name: unknown) =>
            typeof name === 'string' &&
            bundle.ir.screens.some((s) => s.name === name),
        ))
    )
      throw new Error('Select known screens.');
    if (
      request.start !== undefined &&
      (typeof request.start !== 'string' ||
        !bundle.ir.screens.some((s) => s.name === request.start))
    )
      throw new Error('Start screen is not in the bundle.');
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
    if (flow) {
      const report = await buildFlow(
        figma,
        page,
        bundle,
        request.start === undefined ? {} : { start: request.start as string },
        variables,
      );
      figma.currentPage.selection = report.frames;
      if (report.frames.length)
        figma.viewport.scrollAndZoomIntoView(report.frames);
      figma.ui.postMessage({
        type: 'result',
        fidelity: report.fidelity,
        message: `Flow from ${report.start}: ${report.created.length} created, ${report.updated.length} updated, ${report.unchanged.length} unchanged, ${report.removed.length} removed; ${report.reactions} links set (${report.fidelity.instances} instances, ${report.fidelity.placeholders} placeholders).${report.removed.length ? `\nRemoved: ${report.removed.join(', ')}` : ''}${report.fallbacks.length ? `\n${report.fallbacks.map((f) => `${f.file}:${f.line}: ${f.id}: ${f.reason}`).join('\n')}` : ''}${[...overlayTodo(report), ...report.warnings].map((line) => `\n${line}`).join('')}`,
      });
      return;
    }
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
      fidelity: report.fidelity,
      message: `Created ${report.frames.length} frames (${report.fidelity.instances} instances, ${report.fidelity.placeholders} placeholders). Bound variables: ${report.bound.join(', ') || 'none'}.${report.fallbacks.length ? `\n${report.fallbacks.map((f) => `${f.file}:${f.line}: ${f.id}: ${f.reason}`).join('\n')}` : ''}${report.warnings.length ? `\n${report.warnings.join('\n')}` : ''}`,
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
