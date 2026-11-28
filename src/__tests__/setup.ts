import "@testing-library/jest-dom/vitest";

// Provide deterministic ResizeObserver stub for jsdom Leaflet & layout tests
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
