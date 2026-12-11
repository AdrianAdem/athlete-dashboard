import { describe, expect, it, vi } from "vitest";

// These tests cover pure layout logic. The module also imports the Supabase
// client, which throws without env variables (as in CI), so stub it out.
vi.mock("./supabase", () => ({ supabase: {} }));
vi.mock("./auth", () => ({ uid: () => "user-1" }));

import {
  DEFAULT_LAYOUT,
  hiddenWidgets,
  nextSize,
  normalizeLayout,
  sizeForDrag,
} from "./dashboard-layout";

describe("normalizeLayout", () => {
  it("keeps a valid saved layout as it is", () => {
    const saved = [
      { id: "todos", size: "l" },
      { id: "kalorien", size: "m" },
    ];
    expect(normalizeLayout(saved)).toEqual(saved);
  });

  it("falls back to the default when nothing usable is stored", () => {
    expect(normalizeLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(normalizeLayout({ widgets: [] })).toEqual(DEFAULT_LAYOUT);
  });

  it("keeps an empty list: the user removed every widget", () => {
    expect(normalizeLayout([])).toEqual([]);
  });

  it("drops unknown widgets, duplicates and junk entries", () => {
    expect(
      normalizeLayout([
        { id: "kalorien", size: "l" },
        { id: "aktien", size: "s" },
        { id: "kalorien", size: "m" },
        null,
        "wasser",
      ]),
    ).toEqual([{ id: "kalorien", size: "l" }]);
  });

  it("replaces a size the widget does not support with its first size", () => {
    expect(normalizeLayout([{ id: "schnellzugriff", size: "s" }])).toEqual([
      { id: "schnellzugriff", size: "m" },
    ]);
    expect(normalizeLayout([{ id: "wasser" }])).toEqual([{ id: "wasser", size: "s" }]);
  });

  it("does not hand out the default array itself", () => {
    const layout = normalizeLayout(undefined);
    layout[0].size = "m";
    expect(DEFAULT_LAYOUT[0].size).toBe("l");
  });
});

describe("editing", () => {
  it("cycles sizes within what the widget allows", () => {
    expect(nextSize({ id: "kalorien", size: "l" })).toBe("m");
    expect(nextSize({ id: "kalorien", size: "m" })).toBe("l");
    expect(nextSize({ id: "schnellzugriff", size: "m" })).toBe("m");
  });

  it("lists the widgets that can still be added", () => {
    expect(hiddenWidgets(DEFAULT_LAYOUT)).toEqual(["erholung", "schnellzugriff"]);
  });

  it("happy path: remove, resize and add again round-trips through normalize", () => {
    let layout = normalizeLayout(undefined);
    layout = layout.filter((i) => i.id !== "wasser");
    layout = layout.map((i) => (i.id === "todos" ? { ...i, size: nextSize(i) } : i));
    layout = [...layout, { id: "wasser", size: "m" }];
    // What saveLayout writes is what loadLayout reads back.
    expect(normalizeLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
    expect(layout.find((i) => i.id === "todos")?.size).toBe("l");
    expect(layout.at(-1)).toEqual({ id: "wasser", size: "m" });
  });
});

describe("sizeForDrag", () => {
  const cell = { w: 170, h: 190, gap: 12 };
  it("snaps to the nearest allowed size", () => {
    // todos allows m and l: dragging down past half a row grows it to large
    expect(sizeForDrag({ id: "todos", size: "m" }, 352, 320, cell)).toBe("l");
    expect(sizeForDrag({ id: "todos", size: "l" }, 352, 220, cell)).toBe("m");
    // wasser allows s and m: dragging right widens it
    expect(sizeForDrag({ id: "wasser", size: "s" }, 300, 190, cell)).toBe("m");
    expect(sizeForDrag({ id: "wasser", size: "m" }, 200, 190, cell)).toBe("s");
  });
  it("never picks a size the widget does not support", () => {
    expect(sizeForDrag({ id: "schnellzugriff", size: "m" }, 170, 190, cell)).toBe("m");
  });
});
