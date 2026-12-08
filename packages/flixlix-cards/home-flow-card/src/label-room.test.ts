import { describe, expect, test } from "vite-plus/test";
import { AC_GRID_LABEL_X } from "./ac-scene";
import { Extent } from "./extent";
import { labelAnchor } from "./label-anchors";
import { includeLabel } from "./render-labels";
import { GRID_LABEL_X, type SceneLayout } from "./scene";

const plain: SceneLayout = { car: true };
const withStack: SceneLayout = { car: true, acBattery: true };

/** The width of the room a grid label takes, with `lines` lines beyond its value and name. */
const widthOf = (layout: SceneLayout, lines: number, name?: string) => {
  const extent = new Extent();
  includeLabel(extent, "grid", lines, { layout, name });
  const box = extent.viewBox(0, 0, 0);
  return box.width;
};

describe("beside an AC-coupled battery the scene leaves less room right of the gable", () => {
  test("the grid's label comes in along its cable; without the battery it stays", () => {
    expect(labelAnchor("grid", withStack).at[0]).toBe(AC_GRID_LABEL_X);
    expect(labelAnchor("grid", plain).at[0]).toBe(GRID_LABEL_X);
    expect(AC_GRID_LABEL_X).toBeLessThan(GRID_LABEL_X);
  });

  test("a plain label takes less room; with a status line or without the battery it does not", () => {
    expect(widthOf(withStack, 0)).toBeLessThan(widthOf(plain, 0));
    expect(widthOf(withStack, 1)).toBeCloseTo(widthOf(plain, 1));
  });

  test("a long name still gets its room", () => {
    const longName = "Grid connection, main fuse board";
    expect(widthOf(withStack, 0, longName)).toBeGreaterThan(widthOf(withStack, 0, "Grid"));
  });
});
