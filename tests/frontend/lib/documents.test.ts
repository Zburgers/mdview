import { describe, expect, it } from "vitest";
import { normalizeSettings, stepZoom } from "../../../src/lib/defaults";
import { documentStats, editTab, fileContents, tabFromFile } from "../../../src/lib/documents";
import { errorMessage } from "../../../src/lib/errors";
import { folderLabel } from "../../../src/lib/paths";
import { formatShortcut } from "../../../src/lib/platform";
import { lineStates, tokenizeLine, withHits } from "../../../src/lib/sourceTokens";

const read = (contents: string) => tabFromFile({ path: "/n/a.md", contents, lossy: false }, "t");

describe("file contents round trip", () => {
  it.each(["a\nb\n", "a\r\nb\r\n", "\uFEFF# Title\r\ntext", "", "no newline"])("writes back exactly what it read: %j", (contents) => {
    const tab = read(contents);
    expect(tab.markdown).not.toMatch(/\r|\uFEFF/);
    expect(fileContents(tab, tab.markdown)).toBe(contents);
  });

  it("is dirty only while it differs from disk", () => {
    const tab = read("a");
    expect(editTab(tab, "ab").dirty).toBe(true);
    expect(editTab(editTab(tab, "ab"), "a").dirty).toBe(false);
  });
});

describe("settings", () => {
  it("replaces unknown values from a hand-edited file", () => {
    const settings = normalizeSettings({ theme: "neon" as never, documentZoom: Number.NaN, pageWidth: "huge" as never, viewMode: "split" });
    expect(settings).toMatchObject({ theme: "system", documentZoom: 100, pageWidth: "standard", viewMode: "split", wordWrap: true });
    expect(normalizeSettings({ documentZoom: 9000 }).documentZoom).toBe(300);
  });

  it("steps zoom through fixed levels and stops at both ends", () => {
    expect([stepZoom(100, 1), stepZoom(100, -1), stepZoom(300, 1), stepZoom(50, -1), stepZoom(93, 1)]).toEqual([110, 90, 300, 50, 100]);
  });
});

describe("labels", () => {
  it("shortens home folders and names network mounts by host", () => {
    expect(folderLabel("/home/someone/notes/a.md")).toBe("~/notes");
    expect(folderLabel("C:\\Users\\someone\\Docs\\a.md")).toBe("~/Docs");
    expect(folderLabel("/run/user/1000/gvfs/sftp:host=server,user=me/srv/a.md")).toBe("server: /srv");
    expect(folderLabel("/a.md")).toBe("/");
  });

  it("writes shortcuts the way each platform does", () => {
    expect(formatShortcut("Mod+Shift+S", "linux")).toBe("Ctrl+Shift+S");
    expect(formatShortcut("Mod+Shift+S", "mac")).toBe("⇧⌘S");
    expect(formatShortcut("Mod+Plus", "windows")).toBe("Ctrl++");
  });

  it("reads failures from strings, errors, and objects", () => {
    expect(errorMessage("disk full", "x")).toBe("disk full");
    expect(errorMessage(new Error("denied"), "x")).toBe("denied");
    expect(errorMessage({ message: "gone" }, "x")).toBe("gone");
    expect(errorMessage(undefined, "x")).toBe("x");
  });

  it("counts words without markup or front matter", () => {
    expect(documentStats("---\ntitle: skip me\n---\n# Two words\n\n[a link](https://example.com/not/counted) it's")).toEqual({ words: 5, minutes: 1 });
    expect(documentStats("- [x] done\n- [ ] open").words).toBe(2);
    expect(documentStats("")).toEqual({ words: 0, minutes: 0 });
  });
});

describe("source colouring", () => {
  it("never adds, drops, or reorders a character", () => {
    const lines = ["---", "title: x", "---", "# Head", "- [x] **b** `c` [l](u) ==m== $x$ <b>", "> > 1. quote", "```js", "# not a heading", "```", "a * b * c", ""];
    const states = lineStates(lines);
    lines.forEach((line, index) => expect(tokenizeLine(line, states[index]).map((segment) => segment.text).join("")).toBe(line));
    expect(states).toEqual(["meta", "meta", "meta", "text", "text", "text", "fence", "code", "fence", "text", "text"]);
  });

  it("splits segments at search hits", () => {
    const parts = withHits(tokenizeLine("say **bold** now", "text"), [{ start: 6, end: 14, current: true }]);
    expect(parts.map((part) => part.text).join("")).toBe("say **bold** now");
    expect(parts.filter((part) => part.hit).map((part) => part.text).join("")).toBe("bold** n");
  });
});
