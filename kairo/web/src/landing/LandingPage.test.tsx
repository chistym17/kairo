import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "./LandingPage";

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  );
}

describe("LandingPage", () => {
  it("renders the project pitch and demo links from React", () => {
    renderLanding();

    expect(
      screen.getByRole("heading", {
        name: /A coding agent that asks first\./i,
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Local-first\. Reads your repo/i),
    ).toBeTruthy();

    const demoLinks = screen.getAllByRole("link", { name: /Open demo/i });
    expect(demoLinks.length).toBeGreaterThanOrEqual(3);
    for (const link of demoLinks) {
      expect(link.getAttribute("href")).toBe("/demo");
    }
    expect(
      screen.getByRole("heading", { name: "A small loop, with you in it." }),
    ).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Docs" }).length).toBeGreaterThanOrEqual(2);
  });

  it("switches workflow steps with tabs and keyboard navigation", () => {
    renderLanding();

    const approve = screen.getByRole("tab", { name: /Approve/i });
    expect(approve.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(approve);
    expect(approve.getAttribute("aria-selected")).toBe("true");
    expect(
      screen.getByRole("heading", { name: "Ask for approval" }),
    ).toBeTruthy();
    expect(screen.getByText("Read-only")).toBeTruthy();

    fireEvent.keyDown(approve, { key: "ArrowRight" });
    expect(
      screen.getByRole("tab", { name: /Verify/i }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("heading", { name: "Edit and report" }),
    ).toBeTruthy();
  });

  it("deep-links workflow steps and keeps tab changes in the URL", () => {
    render(
      <MemoryRouter initialEntries={["/?step=approve"]}>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("tab", { name: /Approve/i }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("heading", { name: "Ask for approval" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Verify/i }));
    expect(
      screen.getByRole("tab", { name: /Verify/i }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("heading", { name: "Edit and report" }),
    ).toBeTruthy();
  });

  it("copies the install command and confirms it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderLanding();
    fireEvent.click(
      screen.getByRole("button", { name: "Copy install command" }),
    );

    await waitFor(() => {
      expect(screen.getByText("Copied")).toBeTruthy();
    });
    expect(writeText).toHaveBeenCalledWith(
      "curl -fsSL https://github.com/chistym17/kairo/releases/latest/download/install.sh | sh",
    );
  });

  it("opens and closes the mobile navigation", () => {
    renderLanding();

    const toggle = screen.getByRole("button", { name: "Open navigation" });
    fireEvent.click(toggle);

    expect(screen.getByRole("navigation", { name: "Mobile" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Close navigation" }).getAttribute(
        "aria-expanded",
      ),
    ).toBe("true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Mobile" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});
