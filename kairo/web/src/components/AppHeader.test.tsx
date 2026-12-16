import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "./AppHeader";

function renderHeader(simulated: boolean, onReplay?: () => void) {
  return render(
    <MemoryRouter>
      <AppHeader
        workspace="demo-workspace"
        branch="demo"
        mode="agent"
        model="demo-model"
        simulated={simulated}
        onReplay={onReplay}
      />
    </MemoryRouter>,
  );
}

describe("AppHeader", () => {
  it("labels simulated demos and offers replay", () => {
    const replay = vi.fn();
    renderHeader(true, replay);

    expect(
      screen.getByText(
        "Interactive demo · simulated run · no files or API calls",
      ),
    ).toBeTruthy();
    expect(screen.getByText("simulated")).toBeTruthy();
    expect(screen.queryByText("connected")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(replay).toHaveBeenCalledOnce();
  });

  it("keeps live navigation visible", () => {
    renderHeader(false);

    expect(screen.getByRole("link", { name: "Sessions" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
    expect(screen.queryByText(/simulated run/)).toBeNull();
  });
});
