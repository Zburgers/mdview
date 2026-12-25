type Rgb = [number, number, number];

const fallback: Record<string, string> = {
  "--page": "#ffffff",
  "--text": "#1d1d1d",
  "--text-2": "#545454",
  "--accent-text": "#0054b6",
  "--hue-tip": "#12805c",
  "--hue-important": "#7326d3",
  "--hue-warning": "#9c5700",
  "--hue-danger": "#c9252d",
  "--hue-type": "#7a5b00",
  "--hue-attr": "#a3246b"
};

/** Builds Mermaid's variables from the active theme so diagrams match the page around them. */
export function mermaidThemeVariables(element: HTMLElement): Record<string, unknown> {
  const style = getComputedStyle(element);
  const token = (name: string) => {
    const value = style.getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback[name];
  };
  const page = token("--page");
  const text = token("--text");
  const accent = token("--accent-text");
  const hues = [
    accent, token("--hue-tip"), token("--hue-important"), token("--hue-warning"),
    token("--hue-danger"), token("--hue-attr"), token("--hue-type"), token("--text-2")
  ];
  const fill = (hue: string, amount = 0.16) => mix(page, hue, amount);
  const line = mix(page, text, 0.58);
  const darkMode = luminance(page) < 0.4;
  const scale: Record<string, string> = {};
  for (let index = 0; index < 12; index += 1) {
    const hue = hues[index % hues.length];
    const strong = fill(hue, index < hues.length ? 0.34 : 0.22);
    scale[`cScale${index}`] = strong;
    scale[`cScaleLabel${index}`] = text;
    scale[`cScalePeer${index}`] = fill(hue, 0.6);
    scale[`cScaleInv${index}`] = fill(hue, 0.6);
    scale[`pie${index + 1}`] = strong;
    if (index < 8) {
      scale[`git${index}`] = fill(hue, 0.7);
      scale[`gitBranchLabel${index}`] = page;
      scale[`gitInv${index}`] = page;
      scale[`fillType${index}`] = fill(hue, 0.2);
    }
  }

  return {
    ...scale,
    darkMode,
    background: page,
    fontFamily: '"Source Sans 3 Variable", system-ui, sans-serif',
    fontSize: "15px",
    primaryColor: fill(accent),
    primaryTextColor: text,
    primaryBorderColor: fill(accent, 0.62),
    secondaryColor: fill(hues[2]),
    secondaryTextColor: text,
    secondaryBorderColor: fill(hues[2], 0.62),
    tertiaryColor: mix(page, text, 0.06),
    tertiaryTextColor: text,
    tertiaryBorderColor: mix(page, text, 0.28),
    mainBkg: fill(accent),
    nodeBorder: fill(accent, 0.62),
    nodeTextColor: text,
    textColor: text,
    titleColor: text,
    lineColor: line,
    defaultLinkColor: line,
    arrowheadColor: line,
    edgeLabelBackground: page,
    clusterBkg: mix(page, text, 0.04),
    clusterBorder: mix(page, text, 0.24),
    noteBkgColor: fill(hues[3], 0.18),
    noteTextColor: text,
    noteBorderColor: fill(hues[3], 0.55),
    actorBkg: fill(accent),
    actorBorder: fill(accent, 0.62),
    actorTextColor: text,
    actorLineColor: mix(page, text, 0.35),
    signalColor: line,
    signalTextColor: text,
    labelBoxBkgColor: mix(page, text, 0.07),
    labelBoxBorderColor: mix(page, text, 0.3),
    labelTextColor: text,
    loopTextColor: text,
    activationBkgColor: fill(accent, 0.3),
    activationBorderColor: fill(accent, 0.62),
    sequenceNumberColor: page,
    sectionBkgColor: fill(accent, 0.1),
    altSectionBkgColor: page,
    sectionBkgColor2: fill(hues[2], 0.1),
    taskBkgColor: fill(accent, 0.34),
    taskBorderColor: fill(accent, 0.62),
    taskTextColor: text,
    taskTextLightColor: text,
    taskTextDarkColor: text,
    taskTextOutsideColor: text,
    activeTaskBkgColor: fill(hues[1], 0.34),
    activeTaskBorderColor: fill(hues[1], 0.62),
    doneTaskBkgColor: mix(page, text, 0.16),
    doneTaskBorderColor: mix(page, text, 0.36),
    critBkgColor: fill(hues[4], 0.34),
    critBorderColor: fill(hues[4], 0.7),
    todayLineColor: hues[4],
    gridColor: mix(page, text, 0.18),
    pieTitleTextColor: text,
    pieSectionTextColor: text,
    pieLegendTextColor: text,
    pieStrokeColor: page,
    pieOuterStrokeColor: mix(page, text, 0.24),
    pieOpacity: "1",
    commitLabelColor: text,
    commitLabelBackground: mix(page, text, 0.08),
    tagLabelColor: text,
    tagLabelBackground: fill(accent, 0.2),
    tagLabelBorder: fill(accent, 0.62),
    classText: text,
    labelColor: text,
    altBackground: mix(page, text, 0.05),
    attributeBackgroundColorOdd: page,
    attributeBackgroundColorEven: mix(page, text, 0.05),
    errorBkgColor: fill(hues[4]),
    errorTextColor: text,
    quadrant1Fill: fill(accent, 0.18),
    quadrant2Fill: fill(hues[1], 0.14),
    quadrant3Fill: mix(page, text, 0.05),
    quadrant4Fill: fill(hues[2], 0.14),
    quadrantPointFill: accent,
    quadrantPointTextFill: text,
    quadrantTitleFill: text,
    quadrantXAxisTextFill: text,
    quadrantYAxisTextFill: text,
    radar: { axisColor: line, axisStrokeWidth: 1, graticuleColor: line, graticuleOpacity: 0.1, curveOpacity: 0.35 },
    xyChart: {
      backgroundColor: page,
      titleColor: text,
      xAxisLabelColor: text,
      xAxisTitleColor: text,
      xAxisTickColor: line,
      xAxisLineColor: line,
      yAxisLabelColor: text,
      yAxisTitleColor: text,
      yAxisTickColor: line,
      yAxisLineColor: line,
      plotColorPalette: hues.map((hue) => fill(hue, 0.72)).join(",")
    }
  };
}

export function mix(from: string, to: string, amount: number): string {
  const a = parse(from);
  const b = parse(to);
  return `#${a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, "0")).join("")}`;
}

function parse(hex: string): Rgb {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as Rgb;
}

function luminance(hex: string): number {
  const [r, g, b] = parse(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
