import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import UniversalAssetComparisonPanel from "@/components/tools/correlation/UniversalAssetComparisonPanel";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

vi.mock("@/components/AssetSearchInput", () => ({
  default: () => <div data-testid="mock-asset-search-input">Mock Asset Search Input</div>,
}));

const originalFetch = global.fetch;

const assetsCatalogPayload = {
  assets: [
    {
      symbol: "TUPRS",
      name: "Tupras",
      class: "EQUITY",
      category: "BIST_STOCK",
      aliases: ["tuprs", "tupras"],
    },
  ],
  aliasDictionary: {
    tuprs: "TUPRS",
    tupras: "TUPRS",
  },
  meta: {
    mode: "realtime_gateway",
    provider: "test-provider",
    fetchedAtIso: "2026-06-08T12:00:00.000Z",
    note: "test payload",
  },
} as const;

describe("UniversalAssetComparisonPanel visual hooks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it("renders the requested vault visual hooks in compare and discover modes", async () => {
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify(assetsCatalogPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    render(<UniversalAssetComparisonPanel />);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/assets", expect.any(Object));
    });

    const panelShell = document.querySelector(".tools-panel-shell");
    expect(panelShell).not.toBeNull();
    expect(panelShell).toHaveClass("tools-panel-shell--vault");
    expect(document.querySelector(".tools-mode-switcher")).not.toBeNull();
    expect(document.querySelector(".tools-field-shell")).not.toBeNull();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1mo" } });

    expect(screen.getByTestId("mock-asset-search-input")).toBeInTheDocument();
    expect(document.querySelector(".tools-quick-pick")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Profil Keşfet" }));

    const discoverCta = screen.getByRole("button", { name: "Adım 4 · Profili Tara" });
    expect(document.querySelector(".tools-preset-card")).not.toBeNull();
    expect(discoverCta).toHaveClass("tools-cta-primary");
  });
});
