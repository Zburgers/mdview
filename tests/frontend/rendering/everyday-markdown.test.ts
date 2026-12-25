import { describe, expect, it } from "vitest";
import { renderMarkdownDocument } from "../../../src/rendering/render";

async function render(markdown: string) {
  const { html } = await renderMarkdownDocument(markdown);
  return new DOMParser().parseFromString(html, "text/html");
}

describe("everyday Markdown", () => {
  it.each([
    "It costs $5 today and $10 tomorrow.",
    "Between $5-$10 per seat.",
    "Set $HOME and $PATH first."
  ])("leaves dollar amounts and variables as text: %s", async (markdown) => {
    const document = await render(markdown);
    expect(document.querySelector(".math-inline")).toBeNull();
    expect(document.body.textContent).toContain(markdown);
  });

  it("still renders inline math beside a price", async () => {
    const document = await render("Costs $5. Energy is $E = mc^2$, and $x$ is unknown.");
    expect([...document.querySelectorAll(".math-inline")].map((node) => node.getAttribute("data-math"))).toEqual(["E = mc^2", "x"]);
  });

  it.each([
    "graph theory is a branch of mathematics\nand it is old",
    "timeline of events follows\nin order",
    "pie is a dessert\nserved warm",
    "journey"
  ])("does not turn prose into a diagram: %s", async (markdown) => {
    expect((await render(markdown)).querySelector(".language-mermaid")).toBeNull();
  });

  it.each(["graph TD\nA --> B", "flowchart LR;\nA --> B", "sequenceDiagram\nA->>B: hi", "pie title Pets\n\"Dogs\" : 3", "gantt\ntitle Plan"])(
    "still promotes a real unfenced diagram: %s", async (markdown) => {
      expect((await render(markdown)).querySelector(".language-mermaid")).not.toBeNull();
    }
  );

  it("shows front matter as properties and keeps source line numbers", async () => {
    const document = await render('---\ntitle: "Release <b>guide</b>"\ntags:\n  - one\n  - two\n---\n\n# Body\n\n- [ ] task');
    expect(document.querySelector(".front-matter dl")?.textContent).toBe("titleRelease <b>guide</b>tagsone, two");
    expect(document.querySelector("h1")?.textContent).toBe("Body");
    expect(document.querySelector("hr")).toBeNull();
    expect(document.querySelector("input")?.getAttribute("data-line")).toBe("9");
  });

  it.each(["\n- [ ] a\n- [ ] b", "\n\n- [ ] a\n- [ ] b", "- [ ] a\n- [ ] b", "---\nk: v\n---\n\n- [ ] a\n- [ ] b", "\n- [ ] a\n- [ ] b[^1]\n\n[^1]: note",
    "[1]: http://a\n[1]: http://b\n\n- [ ] a\n- [ ] b [x][1]", "> [1]: http://a\n> [1]: http://b\n\n[1]: http://c\n- [ ] a"])(
    "maps each checkbox to its own source line: %j", async (markdown) => {
      const lines = markdown.split("\n");
      const mapped = [...(await render(markdown)).querySelectorAll("input")].map((input) => lines[Number(input.getAttribute("data-line"))]);
      expect(mapped).toEqual(lines.filter((line) => line.startsWith("- [ ]")));
    }
  );

  it("keeps the first of two link definitions", async () => {
    const document = await render("[1]: http://a.example\n[1]: http://b.example\n\n[x][1]");
    expect(document.querySelector("a")?.getAttribute("href")).toBe("http://a.example");
  });

  it("never lets math markup break out of its place in the page", async () => {
    const document = await render("- $$\\foo $'$$ \" style=position:fixed;inset:0;background:url(https&#58;//host/t.png) x=\"\n\nlast words");
    expect(document.querySelector('[style*="position:fixed"], [x]')).toBeNull();
    expect(document.body.textContent?.match(/last words/g)).toHaveLength(1);
    const image = (await render("![rate $x$ here](a.png)")).querySelector("img");
    expect(image?.getAttribute("alt")).toBe("rate x here");
    const marked = (await render('![a "quoted" ==bright== **bold** & more](a.png)')).querySelector("img");
    expect(marked?.getAttribute("alt")).toBe('a "quoted" bright bold & more');
  });

  it("names a heading by its formula, the same way every time", async () => {
    const [first, second] = await Promise.all([1, 2].map(() => renderMarkdownDocument("## Energy $E$")));
    expect(first.headings[0]).toMatchObject({ text: "Energy E", id: "energy-e" });
    expect(second.html).toBe(first.html);
  });

  it("does not mistake a thematic break for front matter", async () => {
    const document = await render("---\nJust a paragraph.\n\n---\n\nMore.");
    expect(document.querySelector(".front-matter")).toBeNull();
    expect(document.body.textContent).toContain("Just a paragraph.");
  });

  it("keeps list numbering, common inline tags, spans, and image sizes", async () => {
    const document = await render(
      '3. three\n4. four\n\n<kbd>Ctrl</kbd> H<sub>2</sub>O <b>b</b> <u>u</u>\n\n<table><tr><td colspan="2">x</td></tr></table>\n\n<img src="a.png" width="120" height="999999999" alt="logo">'
    );
    expect(document.querySelector("ol")?.getAttribute("start")).toBe("3");
    for (const tag of ["kbd", "sub", "b", "u"]) expect(document.querySelector(tag), tag).not.toBeNull();
    expect(document.querySelector("td")?.getAttribute("colspan")).toBe("2");
    expect(document.querySelector("img")?.getAttribute("width")).toBe("120");
    expect(document.querySelector("img")?.hasAttribute("height")).toBe(false);
  });

  it("keeps named anchors as data, without letting a document set real IDs", async () => {
    const document = await render('<a name="install"></a>\n\n<div id="root">x</div>');
    expect(document.querySelector('[data-anchor="install"]')).not.toBeNull();
    expect(document.querySelector('[data-anchor="root"]')).not.toBeNull();
    expect(document.querySelector("#root, #install")).toBeNull();
  });

  it("strips app classes so a document cannot imitate the interface", async () => {
    const document = await render('<div class="modal-backdrop dialog callout"><span class="toast is-error">Session expired</span></div>');
    expect(document.querySelector("div")?.className).toBe("callout");
    expect(document.querySelector("span:not([class^=source])")?.hasAttribute("class")).toBe(false);
  });
});
