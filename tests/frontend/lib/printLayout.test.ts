import { describe, expect, it } from "vitest";
import { keepHeadingsWithFigures } from "../../../src/lib/printLayout";
import { renderMarkdownDocument } from "../../../src/rendering/render";

describe("print layout", () => {
  it("groups headings with the figure after them and leaves text alone", async () => {
    const page = document.createElement("article");
    page.innerHTML = (await renderMarkdownDocument("# Text\n\none\n\n## Formula\n\n### Now\n\n$$\nx\n$$\n\ntwo\n\n$$\ny\n$$")).html;
    keepHeadingsWithFigures(page);

    const groups = [...page.querySelectorAll(".print-group")];
    expect(groups).toHaveLength(1);
    expect([...groups[0].querySelectorAll("h2, h3, .math-block")].map((node) => node.tagName)).toEqual(["H2", "H3", "DIV"]);
    expect(page.querySelectorAll(".math-block")).toHaveLength(2);
    expect(page.querySelector("h1")?.parentElement).toBe(page);
  });
});
