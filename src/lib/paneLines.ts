const MARKERS = ".source-anchor[data-source-line], .source-block[data-source-line]";

/** The source line at the top of whichever pane is given, used to keep your place between views. */
export function topLine(source: HTMLElement | null, preview: HTMLElement | null): number | null {
  if (preview) {
    if (preview.scrollTop <= 0) return 0;
    const top = preview.getBoundingClientRect().top + 8;
    let line: number | null = null;
    for (const marker of preview.querySelectorAll<HTMLElement>(MARKERS)) {
      if (marker.getBoundingClientRect().top > top) break;
      line = Number(marker.dataset.sourceLine);
    }
    return line;
  }
  if (!source) return null;
  const lines = source.querySelectorAll<HTMLElement>(".ln");
  let low = 0;
  let high = lines.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (lines[middle].offsetTop <= source.scrollTop + 8) low = middle;
    else high = middle - 1;
  }
  return lines.length > 0 ? low : null;
}

export function scrollToLine(line: number, source: HTMLElement | null, preview: HTMLElement | null): void {
  if (source) {
    const element = source.querySelectorAll<HTMLElement>(".ln")[line];
    if (element) source.scrollTop = line === 0 ? 0 : element.offsetTop;
  }
  if (preview) {
    if (line === 0) {
      preview.scrollTop = 0;
      return;
    }
    let target: HTMLElement | null = null;
    for (const marker of preview.querySelectorAll<HTMLElement>(MARKERS)) {
      if (Number(marker.dataset.sourceLine) > line) break;
      target = marker;
    }
    if (target) preview.scrollTop += target.getBoundingClientRect().top - preview.getBoundingClientRect().top;
  }
}
