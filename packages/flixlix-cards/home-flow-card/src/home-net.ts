import { type HouseWire, scaledReading, type UnitFamily } from "@flixlix-cards/shared/card-state";
import { type Label } from "./labels";
import { type FlowConfig } from "./types";

/**
 * What the car and the heat pump draw from the home: the car only while it charges, not while it
 * feeds the home. In W, or in Wh over a period on an energy card, as the home reads.
 */
export const appliancesDraw = (wires: HouseWire[]): number =>
  wires.reduce((sum, wire) => {
    if (wire.node === "heat_pump" || (wire.node === "car" && !wire.intoInverter)) {
      return sum + wire.power;
    }
    return sum;
  }, 0);

/**
 * With the home's `subtract_individual`, its label shows the rest of the home: what the home
 * draws less the car and the heat pump, as Power Flow Card Plus takes its individual devices off.
 * The home wire still carries it all, as the outlet feeds both.
 */
export const homeWithoutAppliances = (
  labels: Label[],
  wires: HouseWire[],
  config: FlowConfig,
  family: UnitFamily
): Label[] => {
  const home = config.entities.home;
  const homeWire = wires.find((wire) => wire.node === "home");
  if (!home?.subtract_individual || !homeWire) {
    return labels;
  }
  const rest = Math.max(homeWire.power - appliancesDraw(wires), 0);
  const reading = scaledReading(config, family, rest, {
    unit: home.unit_of_measurement,
    decimals: home.decimals,
    reading: true,
  });
  return labels.map((label) => (label.node === "home" ? { ...label, reading } : label));
};
