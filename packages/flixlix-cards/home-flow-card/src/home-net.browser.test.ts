import { describe, expect, test } from "vite-plus/test";
import { fakeHass, sensor, type StateFixtures } from "@flixlix-cards/shared/testing/fake-hass";
import { mountCard } from "@flixlix-cards/shared/testing/mount-card";
import { HomeFlowCard } from "./home-flow-card";

/** A home drawing 3 kW off the grid: the car charging at 1.2 kW, the heat pump on 0.8 kW. */
const states = (car = "1200"): StateFixtures => ({
  "sensor.grid": "3000",
  "sensor.home": "3000",
  "sensor.car_power": car,
  "sensor.heat_pump_power": "800",
  "climate.heat_pump": sensor("heat", {
    unit: undefined,
    attributes: { hvac_action: "heating", current_temperature: 38, temperature: 45 },
  }),
});

const mountHouse = (subtract: boolean | undefined, fixtures: StateFixtures = states()) =>
  mountCard(
    HomeFlowCard,
    {
      type: "custom:home-flow-card",
      animate_numbers: false,
      grid: { entity: "sensor.grid" },
      home: { entity: "sensor.home", subtract_individual: subtract },
      car: { entity: "sensor.car_power" },
      heat_pump: { entity: "sensor.heat_pump_power", climate: "climate.heat_pump" },
    },
    fakeHass({ states: fixtures })
  );

/** What a node's label reads: its number and unit. */
const reading = (root: ShadowRoot, node: string) => {
  const label = root.querySelector(`.label.${node}`);
  const number = label?.querySelector(".number")?.textContent?.trim();
  return `${number} ${label?.querySelector(".unit")?.getAttribute("data-word") ?? ""}`.trim();
};

/** How long the home wire's pulse takes, which follows the power it carries. */
const homePulse = (root: ShadowRoot) =>
  root.querySelector<SVGElement>(".power.home .pulse")?.style.animationDuration;

describe("the home's subtract_individual takes the car and the heat pump off its label", () => {
  test("off, the home reads all it draws", async () => {
    const { root } = await mountHouse(undefined);
    expect(reading(root, "home")).toBe("3 kW");
  });

  test("on, it reads the rest of the home; its wire still carries it all", async () => {
    const all = await mountHouse(false);
    const { root } = await mountHouse(true);
    expect(reading(root, "home")).toBe("1 kW");
    expect(homePulse(root)).toBe(homePulse(all.root));
  });

  test("a car feeding the home is not taken off", async () => {
    const { root } = await mountHouse(true, states("-1000"));
    expect(reading(root, "home")).toBe("2.2 kW");
  });
});
