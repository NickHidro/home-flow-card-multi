import { energyReader, type HouseWire, wattsReader } from "@flixlix-cards/shared/card-state";
import { type HomeAssistant } from "custom-card-helpers";
import { describe, expect, test } from "vite-plus/test";
import {
  acBatteryEntities,
  acBatteryLabel,
  acBatteryReading,
  homeAcBattery,
} from "./ac-battery-node";
import {
  type FlowConfig,
  type HomeFlowCardConfig,
  type HouseAcBattery,
  toFlowViews,
} from "./types";

/** States as Home Assistant holds them, each with its unit. */
const hass = (states: Record<string, [state: string, unit?: string]>): HomeAssistant => {
  const partialHass: Partial<HomeAssistant> = {
    states: Object.fromEntries(
      Object.entries(states).map(([id, [state, unit]]) => [
        id,
        {
          entity_id: id,
          state,
          attributes: unit ? { unit_of_measurement: unit } : {},
          last_changed: "",
          last_updated: "",
          context: { id: "", user_id: null, parent_id: null },
        },
      ])
    ),
  };
  return partialHass as HomeAssistant;
};

const pair: HouseAcBattery = {
  name: "FoxESS",
  entity: { consumption: "sensor.foxess_discharge", production: "sensor.foxess_charge" },
  state_of_charge: "sensor.foxess_soc",
};

const live = (states: HomeAssistant, battery: HouseAcBattery | undefined) =>
  acBatteryReading(battery, wattsReader(states), "power");

/** A card config with only what the AC-coupled battery reads. */
const card = (mode: "power" | "energy") =>
  ({ mode, entities: {}, ac_battery: { entity: "sensor.foxess_net" } }) as unknown as FlowConfig;

describe("AC-coupled battery reading", () => {
  test("a pair reads production as charge and consumption as discharge, kW in W", () => {
    const states = hass({
      "sensor.foxess_charge": ["0", "kW"],
      "sensor.foxess_discharge": ["1.25", "kW"],
    });
    expect(live(states, pair)).toMatchObject({ into: 0, outOf: 1250 });
  });

  test("a single sensor reads positive as discharge live, invert_state swaps it", () => {
    const states = hass({ "sensor.foxess_net": ["-800", "W"] });
    expect(live(states, { entity: "sensor.foxess_net" })).toMatchObject({ into: 800, outOf: 0 });
    expect(live(states, { entity: "sensor.foxess_net", invert_state: true })).toMatchObject({
      into: 0,
      outOf: 800,
    });
  });

  test("over a period a single sensor reads positive as charge, as the main battery's does", () => {
    const states = hass({ "sensor.foxess_net": ["0", "kWh"] });
    const read = energyReader(states, { "sensor.foxess_net": 2000 }, true);
    expect(acBatteryReading({ entity: "sensor.foxess_net" }, read, "energy")).toMatchObject({
      into: 2000,
      outOf: 0,
    });
  });

  test("power under display_zero_tolerance reads as none", () => {
    const states = hass({
      "sensor.foxess_charge": ["30", "W"],
      "sensor.foxess_discharge": ["0", "W"],
    });
    expect(live(states, { ...pair, display_zero_tolerance: 50 })).toMatchObject({ into: 0 });
    expect(live(states, pair)).toMatchObject({ into: 30 });
  });

  test("an unavailable sensor reads as unknown, not as none", () => {
    const states = hass({ "sensor.foxess_net": ["unavailable"] });
    expect(live(states, { entity: "sensor.foxess_net" })).toMatchObject({
      into: null,
      outOf: null,
    });
  });

  test("without a power entity it still has an idle wire; without the battery, none", () => {
    expect(live(hass({}), { state_of_charge: "sensor.foxess_soc" })).toEqual({
      into: null,
      outOf: null,
    });
    expect(live(hass({}), undefined)).toBeUndefined();
  });

  test("the home's balance reads it by the card's mode", () => {
    const states = hass({ "sensor.foxess_net": ["-500", "W"] });
    expect(homeAcBattery(card("power"), wattsReader(states))).toMatchObject({
      into: 500,
      outOf: 0,
    });
    expect(homeAcBattery(card("energy"), wattsReader(states))).toMatchObject({
      into: 0,
      outOf: 500,
    });
  });

  test("the card redraws when its power or its charge changes", () => {
    expect(acBatteryEntities(pair)).toEqual([
      "sensor.foxess_discharge",
      "sensor.foxess_charge",
      "sensor.foxess_soc",
    ]);
  });
});

const wire = (power: number, intoInverter: boolean, lane?: -1 | 1): HouseWire => ({
  node: "ac_battery",
  power,
  intoInverter,
  durationSeconds: 1,
  intensity: 0.5,
  color: intoInverter ? "out" : "in",
  reading: { value: power / 1000, unit: "kW", decimals: 1 },
  lane,
});

describe("AC-coupled battery label", () => {
  const soc = hass({ "sensor.foxess_soc": ["64", "%"] });

  test("its power, with its charge and direction under it, as the main battery's", () => {
    expect(acBatteryLabel(soc, "power", [wire(1800, true)], pair, "en")).toMatchObject({
      node: "ac_battery",
      name: "FoxESS",
      reading: { value: 1.8, unit: "kW" },
      status: {
        figure: { value: 64, suffix: " %" },
        direction: "discharging",
        word: "Discharging",
      },
      entity: "sensor.foxess_soc",
    });
  });

  test("idle, it shows its charge alone", () => {
    expect(acBatteryLabel(soc, "power", [wire(0, true)], pair, "en")?.status).toEqual({
      figure: { value: 64, decimals: 0, suffix: " %" },
      direction: undefined,
      word: "",
    });
  });

  test("over a period that ran both ways, a value per lane and no direction", () => {
    const label = acBatteryLabel(
      soc,
      "energy",
      [wire(2000, true, -1), wire(3000, false, 1)],
      pair,
      "en"
    );
    expect(label?.lanes).toEqual([
      { reading: { value: 2, unit: "kW", decimals: 1 }, color: "out" },
      { reading: { value: 3, unit: "kW", decimals: 1 }, color: "in" },
    ]);
    expect(label?.status?.direction).toBeUndefined();
  });

  test("without a power entity its value is a dash; without a name it is a battery", () => {
    const label = acBatteryLabel(
      soc,
      "power",
      [wire(0, true)],
      { state_of_charge: "sensor.foxess_soc" },
      "en"
    );
    expect(label).toMatchObject({ reading: null, name: "AC battery" });
  });

  test("not configured, it has no label", () => {
    expect(acBatteryLabel(soc, "power", [wire(0, true)], undefined, "en")).toBeUndefined();
  });
});

const foxess: HouseAcBattery = {
  name: "FoxESS",
  entity: { consumption: "sensor.foxess_discharge", production: "sensor.foxess_charge" },
  state_of_charge: "sensor.foxess_soc",
};

/** The FoxESS as a period view gets it, with the selector's energy sensors besides the solar. */
const periodOf = (energy: Record<string, unknown>) =>
  toFlowViews({
    type: "custom:home-flow-card",
    ac_battery: foxess,
    energy_entities: { solar: "sensor.solar_energy", ...energy },
  } as HomeFlowCardConfig)?.period.ac_battery;

describe("an AC-coupled battery over a period", () => {
  test("reads its energy sensors, keeping its name and charge", () => {
    const energy = { consumption: "sensor.foxess_out_kwh", production: "sensor.foxess_in_kwh" };
    expect(periodOf({ ac_battery: energy })).toEqual({ ...foxess, entity: energy });
  });

  test("without them it stays drawn, idle, instead of reading its power as energy", () => {
    expect(periodOf({})).toEqual({ ...foxess, entity: undefined });
  });
});
