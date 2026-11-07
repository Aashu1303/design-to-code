declare const __html__: string;
declare const figma: {
  showUI(
    html: string,
    options: { width: number; height: number; themeColors: boolean },
  ): void;
};

figma.showUI(__html__, { width: 520, height: 640, themeColors: true });
