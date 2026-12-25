const HEADING = "h1, h2, h3, h4, h5, h6";
const UNBREAKABLE = ".mermaid-host, .math-block, figure, p:has(> img)";

/**
 * WebKit ignores `break-after: avoid`, which strands a heading above a diagram
 * that moved to the next page. Grouping both keeps them together. Only for the
 * throwaway print copy: it moves nodes the reader view owns.
 */
export function keepHeadingsWithFigures(page: Element): void {
  for (const block of page.querySelectorAll<HTMLElement>(UNBREAKABLE)) {
    const group = [block];
    for (let previous = block.previousElementSibling; previous; previous = previous.previousElementSibling) {
      if (!previous.matches(`${HEADING}, .source-anchor, .markdown-blank-line`)) break;
      group.unshift(previous as HTMLElement);
    }
    if (!group.some((element) => element.matches(HEADING))) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "print-group";
    group[0].before(wrapper);
    wrapper.append(...group);
  }
}
