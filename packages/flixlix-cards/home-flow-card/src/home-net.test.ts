import { type HouseWire } from "@flixlix-cards/shared/card-state";
import { describe, expect, test } from "vite-plus/test";
import { appliancesDraw } from "./home-net";

const wire = (node: HouseWire["node"], power: number, intoInverter = false): HouseWire => ({
  node,
  power,
  intoInverter,
  durationSeconds: 1,
  intensity: 0,
  color: "",
  reading: { value: power, unit: "W", decimals: 0 },
});

describe("what the car and the heat pump draw from the home", () => {
  test("both while the car charges; never the home's own or other wires", () => {
    expect(appliancesDraw([wire("home", 3000), wire("car", 1200), wire("heat_pump", 800)])).toBe(
      2000
    );
    expect(appliancesDraw([wire("grid", 3000, true), wire("solar", 500, true)])).toBe(0);
  });

  test("not a car feeding the home", () => {
    expect(appliancesDraw([wire("car", 1000, true), wire("heat_pump", 800)])).toBe(800);
  });
});
