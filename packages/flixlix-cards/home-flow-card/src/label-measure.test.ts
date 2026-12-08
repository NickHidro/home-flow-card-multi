import { describe, expect, test } from "vite-plus/test";
import { LABEL_UNIT, fitLabels } from "./label-size";
import { LabelRoom, labelTextWidth, type TextWidth } from "./label-room";
import { type Label } from "./labels";

/** Every character half its size wide: enough to tell longer text from shorter. */
const text: TextWidth = (value, size) => value.length * size * 0.5;

const battery = (word: string, name = "Battery"): Label => ({
  node: "battery",
  reading: { value: 1.8, unit: "kW", decimals: 1 },
  name,
  status: { figure: { value: 40, decimals: 0, suffix: " %" }, direction: "discharging", word },
  actions: {},
  entity: "sensor.battery",
});

describe("a label's room is measured from its text", () => {
  test("its widest line sets it", () => {
    const short = labelTextWidth(battery("Charging"), text, undefined);
    expect(labelTextWidth(battery("Discharging"), text, undefined)).toBeGreaterThan(short);
    expect(
      labelTextWidth(battery("", "A battery with a very long name indeed"), text, undefined)
    ).toBeGreaterThan(short);
  });

  test("it only grows, so the card keeps its size as words and numbers change", () => {
    const room = new LabelRoom(() => text);
    const wide = room.widthOf(battery("Discharging"), undefined);
    expect(room.widthOf(battery("Charging"), undefined)).toBe(wide);
    expect(room.reserved("battery")).toBe(wide);
    expect(new LabelRoom(() => text).widthOf(battery("Charging"), undefined)).toBeLessThan(
      wide ?? 0
    );
  });

  test("without anything to measure with, the rough room stays", () => {
    const room = new LabelRoom(() => undefined);
    expect(room.widthOf(battery("Charging"), undefined)).toBeUndefined();
  });
});

/** A scene 300 units wide, with 100 units of labels at their scale against it. */
const boxFor = (scale: number) => ({ x: 0, y: 0, width: 300 + 100 * scale, height: 300 });

describe("labels can grow slower than the scene", () => {
  test("a ratio under 1 draws the scene larger, the labels never under their smallest", () => {
    const even = fitLabels(600, boxFor);
    const slower = fitLabels(600, boxFor, 0.85);
    expect(slower.sceneUnit).toBeGreaterThan(even.sceneUnit);
    expect(slower.labelUnit).toBeLessThan(even.labelUnit);
    expect(fitLabels(400, boxFor, 0.5).labelUnit).toBeCloseTo(LABEL_UNIT.min);
  });
});
