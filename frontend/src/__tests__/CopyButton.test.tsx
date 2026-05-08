import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { CopyButton } from "../components/CopyButton";

// Provide a functional clipboard mock for all tests in this file
beforeAll(() => {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.mocked(navigator.clipboard.writeText).mockReset();
  vi.mocked(navigator.clipboard.writeText).mockResolvedValue(undefined);
});

describe("CopyButton", () => {
  it("renders with default 'Copy' label", () => {
    render(<CopyButton text="hello" />);
    expect(screen.getByRole("button")).toHaveTextContent("Copy");
  });

  it("renders with a custom label", () => {
    render(<CopyButton text="hello" label="Copy Code" />);
    expect(screen.getByRole("button")).toHaveTextContent("Copy Code");
  });

  it("shows Copied! after a successful click", async () => {
    render(<CopyButton text="some text" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(await screen.findByText("✓ Copied!")).toBeInTheDocument();
    expect(vi.mocked(navigator.clipboard.writeText)).toHaveBeenCalledWith("some text");
  });

  it("reverts to original label after 2 seconds", async () => {
    vi.useFakeTimers();
    render(<CopyButton text="text" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
      await Promise.resolve();
    });
    expect(screen.getByText("✓ Copied!")).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2100); });
    expect(screen.getByRole("button")).toHaveTextContent("Copy");

    vi.useRealTimers();
  });
});
