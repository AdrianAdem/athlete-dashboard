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
  WIDGET_PROVIDERS,
  WIDGET_SIZES,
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

  it("replaces a missing or unknown size with the widget's first size", () => {
    expect(normalizeLayout([{ id: "schnellzugriff", size: "xl" }])).toEqual([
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
  it("cycles small, medium, large whatever the start size", () => {
    expect(nextSize({ id: "kalorien", size: "l" })).toBe("s");
    expect(nextSize({ id: "kalorien", size: "s" })).toBe("m");
    expect(nextSize({ id: "kalorien", size: "m" })).toBe("l");
  });

  it("lists the widgets that can still be added", () => {
    expect(hiddenWidgets(DEFAULT_LAYOUT)).toEqual([
      "erholung",
      "ruhepuls",
      "hrv",
      "schlaf",
      "stress",
      "schritte",
      "schnellzugriff",
    ]);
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
  it("snaps to the nearest size", () => {
    // dragging down past half a row grows a medium widget to large
    expect(sizeForDrag({ id: "todos", size: "m" }, 352, 320, cell)).toBe("l");
    expect(sizeForDrag({ id: "todos", size: "l" }, 352, 220, cell)).toBe("m");
    // dragging right widens a small widget, dragging back narrows it
    expect(sizeForDrag({ id: "wasser", size: "s" }, 300, 190, cell)).toBe("m");
    expect(sizeForDrag({ id: "wasser", size: "m" }, 200, 190, cell)).toBe("s");
    // a large widget pulled into one cell becomes small
    expect(sizeForDrag({ id: "kalorien", size: "l" }, 160, 180, cell)).toBe("s");
  });
});

describe("WIDGET_PROVIDERS", () => {
  it("lists every widget under exactly one provider", () => {
    const listed = WIDGET_PROVIDERS.flatMap((p) => [...p.widgets]);
    expect([...listed].sort()).toEqual(Object.keys(WIDGET_SIZES).sort());
  });
});
