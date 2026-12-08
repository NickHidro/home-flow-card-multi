import { type HouseNode } from "@flixlix-cards/shared/card-state";
import { AC_GRID_LABEL_X, AC_LABEL_AT, HUB_Y } from "./ac-scene";
import { CAR_LABEL_AT } from "./car-paths";
import { back } from "./outlet-back";
import { type Point, project } from "./geometry";
import {
  FRONT,
  GENERATOR,
  GENERATOR_X,
  GENERATOR_Y,
  GRID_LABEL_X,
  HEAT_PUMP,
  HEAT_PUMP_FRONT,
  heatPumpBottom,
  heatPumpLeft,
  INVERTER_Y,
  onBattery,
  onRoof,
  PANELS,
  type SceneLayout,
} from "./scene";

/**
 * Where each node's label hangs: the leader line starts at `at` and runs `leader` screen units up
 * (negative) or down, with the label's text running right from it. The anchors keep leaders and
 * labels clear of the wires, the panels and each other.
 */
export type LabelledNode = HouseNode;

/** `side: "left"`: the label hangs left of its leader, its text still starting on the left. */
export type LabelAnchor = { at: Point; leader: number; side?: "left" };

export const LABEL_ANCHORS: Record<Exclude<LabelledNode, "heat_pump">, LabelAnchor> = {
  solar: { at: onRoof(4.2, PANELS.y0), leader: -40 },
  home: { at: [8.1, FRONT + 0.13, 2.35], leader: 44 },
  battery: { at: onBattery(1.8, 3.3), leader: -50 },
  // on the cable before it fades, its label where the generator's goes: live, the two never show together
  grid: { at: [GRID_LABEL_X, INVERTER_Y, 0], leader: -32 },
  // above the generator, right of the battery and below its label
  generator: { at: [GENERATOR_X, GENERATOR_Y, GENERATOR.height], leader: -22 },
  // down from the AC-coupled battery's front, between the home's label and the grid cable
  ac_battery: { at: AC_LABEL_AT, leader: 36 },
  // down from the car's tail, left of the home's label
  car: { at: CAR_LABEL_AT, leader: 24 },
};

/**
 * The heat pump's label hangs left of its leader, into the room left of the house. With a car it
 * rises from the unit's top right corner to above the roof's eave, so it reaches less far left;
 * without one, a label up there would cover the panels, so it hangs down from the unit's foot into
 * the ground the car would take, left of the home's label.
 */
const heatPumpAnchor = (layout: SceneLayout): LabelAnchor => {
  const x = heatPumpLeft(layout);
  const bottom = heatPumpBottom(layout);
  if (!layout.car) {
    return { at: [x, HEAT_PUMP_FRONT, bottom], leader: 26, side: "left" };
  }
  const at: Point = [x + HEAT_PUMP.width - 0.3, HEAT_PUMP_FRONT, bottom + HEAT_PUMP.height];
  // its leader ends left of the roof's slope, clear of the roof and the solar label
  return { at, leader: -58 - project(at)[1], side: "left" };
};

/** Under the grid cable, clear of the generator's label above it. */
const GRID_UNDER_CABLE: LabelAnchor = { at: LABEL_ANCHORS.grid.at, leader: 24, side: "left" };

/**
 * An anchor on the grid cable follows it when the inverter moves for an AC-coupled battery. The
 * grid's own label then comes in closer to the house; under the cable it stays clear of the
 * generator's label, which keeps its place.
 */
const onCable = (anchor: LabelAnchor, layout: SceneLayout): LabelAnchor => {
  if (!layout.acBattery) {
    return anchor;
  }
  const x = anchor === LABEL_ANCHORS.grid ? AC_GRID_LABEL_X : anchor.at[0];
  return { ...anchor, at: [x, HUB_Y, anchor.at[2]] };
};

/** With an AC-coupled battery the outlet's side of the house moves back along the wall. */
const besideStack = (anchor: LabelAnchor, layout: SceneLayout): LabelAnchor =>
  layout.acBattery ? { ...anchor, at: back(anchor.at) } : anchor;

export const labelAnchor = (node: LabelledNode, layout: SceneLayout): LabelAnchor => {
  if (node === "heat_pump") {
    // with a car it stays at the wall's far end
    return layout.car ? heatPumpAnchor(layout) : besideStack(heatPumpAnchor(layout), layout);
  }
  if (node === "home" || node === "car") {
    return besideStack(LABEL_ANCHORS[node], layout);
  }
  if (node === "grid") {
    return onCable(layout.generatorBesideGrid ? GRID_UNDER_CABLE : LABEL_ANCHORS.grid, layout);
  }
  return LABEL_ANCHORS[node];
};
