import { describe, expect, test } from "vite-plus/test";
import { fakeHass, sensor, type StateFixtures } from "@flixlix-cards/shared/testing/fake-hass";
import { mountCard } from "@flixlix-cards/shared/testing/mount-card";
import NumberFlow from "number-flow";
import { HomeFlowCard } from "./home-flow-card";

/** Charges with decimals to spare: the car charging, both batteries discharging. */
const states: StateFixtures = {
  "sensor.grid": "500",
  "sensor.battery": "1000",
  "sensor.battery_soc": sensor("40.456", { unit: "%" }),
  "sensor.ac_discharge": sensor("1.2", { unit: "kW" }),
  "sensor.ac_charge": sensor("0", { unit: "kW" }),
  "sensor.ac_soc": sensor("58.374", { unit: "%" }),
  "sensor.car_power": "2400",
  "sensor.car_soc": sensor("49.6789", { unit: "%" }),
};

const mountHouse = (decimals: number | undefined, animateNumbers = false) =>
  mountCard(
    HomeFlowCard,
    {
      type: "custom:home-flow-card",
      animate_numbers: animateNumbers,
      grid: { entity: "sensor.grid" },
      battery: {
        entity: "sensor.battery",
        state_of_charge: "sensor.battery_soc",
        state_of_charge_decimals: decimals,
      },
      ac_battery: {
        entity: { consumption: "sensor.ac_discharge", production: "sensor.ac_charge" },
        state_of_charge: "sensor.ac_soc",
        state_of_charge_decimals: decimals,
      },
      car: {
        entity: "sensor.car_power",
        state_of_charge: "sensor.car_soc",
        state_of_charge_decimals: decimals,
      },
    },
    fakeHass({ states })
  );

/** The charge a label's status line shows, as text. */
const chargeOf = (root: ShadowRoot, node: string) => {
  const figure = root.querySelector(`.label.${node} .status .figure .number`);
  if (figure instanceof NumberFlow) {
    const format = new Intl.NumberFormat("en", figure.format);
    return `${format.format(Number(figure.dataset.value))}${figure.numberSuffix ?? ""}`;
  }
  return figure?.textContent?.trim();
};

const NODES = ["battery", "ac_battery", "car"] as const;
const charges = (root: ShadowRoot) => NODES.map((node) => chargeOf(root, node));

describe("state_of_charge_decimals sets each charge's decimals", () => {
  test("none by default", async () => {
    const { root } = await mountHouse(undefined);
    expect(charges(root)).toEqual(["40 %", "58 %", "50 %"]);
  });

  test("as many as set, for both batteries and the car", async () => {
    const { root } = await mountHouse(2);
    expect(charges(root)).toEqual(["40.46 %", "58.37 %", "49.68 %"]);
  });

  test("rolling numbers read alike", async () => {
    const { root } = await mountHouse(1, true);
    expect(charges(root)).toEqual(["40.5 %", "58.4 %", "49.7 %"]);
  });

  test("a number out of range is held to one that can be shown", async () => {
    const { root } = await mountHouse(-3);
    expect(charges(root)).toEqual(["40 %", "58 %", "50 %"]);
  });
});
