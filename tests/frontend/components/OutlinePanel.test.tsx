import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OutlinePanel } from "../../../src/components/OutlinePanel";
import type { HeadingEntry } from "../../../src/rendering/types";

const headings: HeadingEntry[] = [
  { id: "intro", text: "Introduction", level: 1, ordinal: 0 },
  { id: "details", text: "Details", level: 3, ordinal: 1 }
];

afterEach(cleanup);

describe("OutlinePanel", () => {
  it("indents headings from the document's own top level", () => {
    render(<OutlinePanel headings={headings} onClose={vi.fn()} onNavigate={vi.fn()} />);
    expect(screen.getByRole("complementary", { name: "Document outline" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Introduction" })).toHaveStyle({ paddingInlineStart: "0.75rem" });
    expect(screen.getByRole("button", { name: "Details" })).toHaveStyle({ paddingInlineStart: "2.5rem" });

    cleanup();
    render(<OutlinePanel headings={[headings[1]]} onClose={vi.fn()} onNavigate={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Details" })).toHaveStyle({ paddingInlineStart: "0.75rem" });
  });

  it("shows an empty state and reports heading navigation", () => {
    const onNavigate = vi.fn();
    render(<OutlinePanel headings={headings} activeHeadingId="details" onClose={vi.fn()} onNavigate={onNavigate} />);

    expect(screen.getByRole("button", { name: "Details" })).toHaveAttribute("aria-current", "location");
    fireEvent.click(screen.getByRole("button", { name: "Introduction" }));
    expect(onNavigate).toHaveBeenCalledWith("intro");

    const empty = render(<OutlinePanel headings={[]} onClose={vi.fn()} onNavigate={vi.fn()} />);
    expect(empty.getByText("No headings in this document.")).toBeInTheDocument();
  });

  it("closes an overlay on Escape and after navigating", () => {
    const onClose = vi.fn();
    render(<OutlinePanel headings={headings} onClose={onClose} onNavigate={vi.fn()} overlay />);

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Introduction" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
