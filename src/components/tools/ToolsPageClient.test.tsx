import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ToolsPageClient from "@/components/tools/ToolsPageClient";

vi.mock("@/components/landing/Navbar", () => ({
  default: () => <div data-testid="mock-navbar">Navbar</div>,
}));

vi.mock("@/components/tools/CorrelationTest", () => ({
  default: () => <div data-testid="mock-correlation-test">CorrelationTest</div>,
}));

vi.mock("@/components/tools/TcmbExchangeRates", () => ({
  default: () => <div data-testid="mock-tcmb-exchange-rates">TcmbExchangeRates</div>,
}));

vi.mock("@/components/tools/BistScreener", () => ({
  default: () => <div data-testid="mock-bist-screener">BistScreener</div>,
}));

vi.mock("@/components/tools/BistDebate", () => ({
  default: () => <div data-testid="mock-bist-debate">BistDebate</div>,
}));

vi.mock("@/components/tools/BistBacktest", () => ({
  default: () => <div data-testid="mock-bist-backtest">BistBacktest</div>,
}));

afterEach(() => {
  cleanup();
});

describe("ToolsPageClient", () => {
  it("renders the vault shell hooks and runtime issue banner hook", async () => {
    render(<ToolsPageClient />);

    const shell = document.querySelector(".tools-shell");
    expect(shell).not.toBeNull();
    expect(shell).toHaveClass("tools-shell--vault");
    expect(shell?.querySelector(".tools-shell__base")).not.toBeNull();
    expect(shell?.querySelector(".tools-shell__aurora")).not.toBeNull();
    expect(shell?.querySelector(".tools-shell__grid")).not.toBeNull();
    expect(shell?.querySelector(".tools-shell__content-frame")).not.toBeNull();

    window.dispatchEvent(
      new ErrorEvent("error", {
        message: "vault runtime failure",
        error: new Error("vault runtime failure"),
      }),
    );

    await waitFor(() => {
      const banner = screen.getByText(/Runtime uyarısı: vault runtime failure/);
      expect(banner).toHaveClass("tools-runtime-banner");
    });
  });
});
