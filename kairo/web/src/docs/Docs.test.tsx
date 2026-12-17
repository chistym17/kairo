import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "../landing/SiteHeader";
import { Docs, DocsNotFound } from "../routes/Docs";
import { DOC_ORDER, DOC_PAGE_BY_ID } from "./navigation";

function renderDocs(page: (typeof DOC_ORDER)[number], path?: string) {
  const meta = DOC_PAGE_BY_ID[page];
  return render(
    <MemoryRouter initialEntries={[path ?? meta.path]}>
      <Routes>
        <Route path={meta.path} element={<Docs page={page} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("docs pages", () => {
  it("renders every docs page with one h1, matching TOC anchors, and an active sidebar item", () => {
    for (const pageId of DOC_ORDER) {
      const meta = DOC_PAGE_BY_ID[pageId];
      const { unmount } = renderDocs(pageId);

      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(document.title).toContain(meta.title);

      const sidebar = screen.getByRole("navigation", {
        name: "Documentation",
      });
      const activeLink = within(sidebar).getByRole("link", {
        name: meta.navLabel,
      });
      expect(activeLink.getAttribute("aria-current")).toBe("page");
      expect(activeLink.getAttribute("href")).toBe(meta.path);

      const toc = screen.getByRole("navigation", { name: "On this page" });
      for (const entry of meta.toc) {
        expect(document.getElementById(entry.id)).toBeTruthy();
        const link = within(toc).getByRole("link", { name: entry.label });
        expect(link.getAttribute("href")).toBe(`#${entry.id}`);
      }

      const firstTocLink = within(toc).getAllByRole("link")[0];
      expect(firstTocLink.getAttribute("aria-current")).toBe("location");

      unmount();
    }
  });

  it("renders the architecture diagram with a text equivalent", () => {
    renderDocs("architecture");

    expect(
      screen.getByText(/Text equivalent of the architecture diagram/i),
    ).toBeTruthy();
    expect(
      screen.getByText(/The browser UI talks to a local Axum server/i),
    ).toBeTruthy();
  });

  it("copies a code block and confirms with a live region", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderDocs("overview");
    fireEvent.click(
      screen.getByRole("button", { name: "Copy quickstart" }),
    );

    await waitFor(() => {
      expect(screen.getByText("quickstart copied to clipboard.")).toBeTruthy();
    });
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("kairo ask \"Give a short overview"),
    );
  });

  it("renders a clean not-found state", () => {
    render(
      <MemoryRouter initialEntries={["/docs/missing"]}>
        <DocsNotFound />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Back to documentation overview" })
        .getAttribute("href"),
    ).toBe("/docs");
  });
});

describe("docs mobile drawer", () => {
  it("traps focus, closes on Escape, returns focus, and contains body scroll", () => {
    renderDocs("overview");

    const trigger = screen.getByRole("button", { name: "Docs menu" });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Documentation" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.body.style.overflow).toBe("hidden");

    const closeButton = within(dialog).getByRole("button", {
      name: "Close documentation menu",
    });
    expect(document.activeElement).toBe(closeButton);

    const focusable = within(dialog).getAllByRole("link");
    const lastLink = focusable[focusable.length - 1];
    lastLink.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    closeButton.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(lastLink);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe("");

    fireEvent.click(trigger);
    const backdrop = document.querySelector(".docs-drawer-backdrop");
    expect(backdrop).toBeTruthy();
    fireEvent.click(backdrop!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("docs header navigation", () => {
  it("uses route-aware landing anchors and marks Docs as current", () => {
    render(
      <MemoryRouter initialEntries={["/docs/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav).getByRole("link", { name: "How it works" }).getAttribute("href"),
    ).toBe("/#how-it-works");
    expect(
      within(nav).getByRole("link", { name: "Install" }).getAttribute("href"),
    ).toBe("/#install");
    expect(
      within(nav).getByRole("link", { name: "Docs" }).getAttribute("href"),
    ).toBe("/docs");
    expect(
      within(nav).getByRole("link", { name: "Docs" }).getAttribute("aria-current"),
    ).toBe("page");
  });

  it("keeps in-page landing anchors on the landing route", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav).getByRole("link", { name: "How it works" }).getAttribute("href"),
    ).toBe("#how-it-works");
  });
});
