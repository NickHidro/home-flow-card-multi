import { describe, expect, test } from "vite-plus/test";
import { houseWireRoute } from "./ac-scene";
import { labelAnchor } from "./label-anchors";
import { BACK_ALONG_WALL, carOffset } from "./outlet-back";
import { type SceneLayout, wireRoute } from "./scene";

const plain: SceneLayout = { car: true };
const withStack: SceneLayout = { car: true, acBattery: true };
const xOf = (node: "home" | "car" | "heat_pump", layout: SceneLayout) =>
  labelAnchor(node, layout).at[0];

describe("with an AC-coupled battery, the outlet's side moves back along the wall", () => {
  test("the home's and the car's labels move back; without the battery they stay", () => {
    expect(xOf("home", withStack)).toBeCloseTo(xOf("home", plain) - BACK_ALONG_WALL);
    expect(xOf("car", withStack)).toBeCloseTo(xOf("car", plain) - BACK_ALONG_WALL);
    expect(carOffset(plain)).toEqual([0, 0]);
    expect(carOffset(withStack)[0]).toBeLessThan(0);
  });

  test("the car's wire moves with it", () => {
    const before = wireRoute("car", plain);
    expect(houseWireRoute("car", withStack)).toEqual(
      before.map(([x, y, z]) => [x - BACK_ALONG_WALL, y, z])
    );
  });

  test("with a car the heat pump stays at the wall's end, its wire only reaching less far", () => {
    const [start, ...rest] = wireRoute("heat_pump", plain);
    const [movedStart, ...movedRest] = houseWireRoute("heat_pump", withStack);
    expect(movedStart).toEqual(start);
    expect(movedRest).toEqual(rest.map(([x, y, z]) => [x - BACK_ALONG_WALL, y, z]));
    expect(xOf("heat_pump", withStack)).toBe(xOf("heat_pump", plain));
  });

  test("without a car the heat pump moves back with the outlet", () => {
    const alone: SceneLayout = { car: false };
    expect(xOf("heat_pump", { ...alone, acBattery: true })).toBeCloseTo(
      xOf("heat_pump", alone) - BACK_ALONG_WALL
    );
  });
});
