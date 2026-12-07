import { type HouseNode } from "@flixlix-cards/shared/card-state";
import { type ChargeLevel } from "@flixlix-cards/shared/utils/severity";
import { mdiSineWave } from "@mdi/js";
import { box, face, type Face, type Point, type Shape } from "./geometry";
import {
  type AcLink,
  type BatteryLook,
  FRONT,
  INVERTER,
  INVERTER_Z,
  LENGTH,
  ON_FRONT,
  ON_GABLE,
  OUTLET_X,
  type SceneGroup,
  type SceneLayout,
  wireRoute,
} from "./scene";

/**
 * An AC-coupled battery's own inverter, on the gable left of the main one and level with it. A
 * short AC wire joins the two: the main inverter stands for the switchboard, as it does for the
 * grid and the home.
 */
export const AC_INVERTER = { y0: 6.2, y1: 7.3, z0: 2.3, z1: 3.4 } as const;
const AC_INVERTER_Y = (AC_INVERTER.y0 + AC_INVERTER.y1) / 2;

const acInverter = (): Shape[] => [
  ...box(
    [LENGTH, AC_INVERTER.y0, AC_INVERTER.z0],
    [0.3, AC_INVERTER.y1 - AC_INVERTER.y0, AC_INVERTER.z1 - AC_INVERTER.z0]
  ),
  {
    kind: "icon",
    face: "gable",
    at: [LENGTH + 0.31, AC_INVERTER_Y, INVERTER_Z],
    size: 0.6,
    path: mdiSineWave,
  },
];

/**
 * The AC-coupled battery: a stack of modules on a plinth, standing on the ground against the
 * gable under its inverter. Its icon and charge bar are on the side facing along x, as the wall
 * battery's are.
 */
const AC_STACK = {
  x1: LENGTH + 0.7,
  y0: 6.15,
  y1: 7.35,
  plinth: 0.14,
  module: 0.46,
  gap: 0.075,
  modules: 3,
} as const;
export const AC_STACK_TOP =
  AC_STACK.plinth + AC_STACK.modules * (AC_STACK.module + AC_STACK.gap) - AC_STACK.gap;

type Strip = { y0: number; y1: number; z0: number; z1: number };
const AC_SOC_STRIP: Strip = { y0: 7.0, y1: 7.18, z0: 0.32, z1: AC_STACK_TOP - 0.18 };

/** A charge bar on a face looking along x, filled from the bottom to `soc` in [0, 1]. */
const chargeBar = (faceX: number, strip: Strip, soc: number | null, level?: ChargeLevel) => {
  const at = (y: number, z: number, offset = 0): Point => [faceX + offset, y, z];
  const top = strip.z0 + (strip.z1 - strip.z0) * Math.min(Math.max(soc ?? 0, 0), 1);
  const fill: Face[] =
    soc === null
      ? []
      : [
          face(
            level ? `soc-${level}` : "soc",
            at(strip.y0, strip.z0, 0.01),
            at(strip.y1, strip.z0, 0.01),
            at(strip.y1, top, 0.01),
            at(strip.y0, top, 0.01)
          ),
        ];
  return [
    face(
      "soc-track",
      at(strip.y0, strip.z0),
      at(strip.y1, strip.z0),
      at(strip.y1, strip.z1),
      at(strip.y0, strip.z1)
    ),
    ...fill,
  ];
};

const acBattery = ({ icon, soc, level }: BatteryLook): Shape[] => {
  const depth = AC_STACK.x1 - LENGTH;
  const width = AC_STACK.y1 - AC_STACK.y0;
  const plinth = box(
    [LENGTH, AC_STACK.y0 + 0.06, 0],
    [depth - 0.06, width - 0.12, AC_STACK.plinth],
    { top: "box-side", front: "box-side", side: "box-side" }
  );
  const modules = Array.from({ length: AC_STACK.modules }, (_, i) =>
    box(
      [LENGTH, AC_STACK.y0, AC_STACK.plinth + i * (AC_STACK.module + AC_STACK.gap)],
      [depth, width, AC_STACK.module]
    )
  ).flat();
  return [
    ...plinth,
    ...modules,
    {
      kind: "icon",
      face: "gable",
      at: [AC_STACK.x1 + 0.01, 6.6, AC_STACK_TOP / 2 + 0.05],
      size: 0.75,
      path: icon,
    },
    ...chargeBar(AC_STACK.x1 + 0.01, AC_SOC_STRIP, soc, level),
  ];
};

/** The AC-coupled battery's inverter and stack. */
export const acFixtures = (look: BatteryLook): SceneGroup[] => [
  { node: "ac_inverter", shapes: acInverter() },
  { node: "ac_battery", shapes: acBattery(look) },
];

/** The AC-coupled battery's two wires; until stage 3 gives them power, plain tracks. */
export const AC_ROUTES: Record<AcLink, Point[]> = {
  // from the second inverter's back side into the main one's front side, level
  ac: [
    [ON_GABLE, AC_INVERTER.y0, INVERTER_Z],
    [ON_GABLE, INVERTER.y1, INVERTER_Z],
  ],
  // up the wall from behind the stack's top into the second inverter's bottom
  dc: [
    [ON_GABLE, AC_INVERTER_Y, AC_STACK_TOP - 0.1],
    [ON_GABLE, AC_INVERTER_Y, AC_INVERTER.z0],
  ],
};

/** Where the home wire runs over both inverters, under the eave. */
export const HOME_OVER_Z = 3.95;
/** The outlet's top, 3.35 up the front wall. */
const OUTLET_TOP = 3.35;

/**
 * With an AC-coupled battery the home wire leaves the inverter's top beside the solar wire, runs
 * along the gable above the second inverter, round the front corner and down into the outlet's top.
 */
const HOME_OVER_ROUTE: Point[] = [
  [OUTLET_X, ON_FRONT, OUTLET_TOP],
  [OUTLET_X, ON_FRONT, HOME_OVER_Z],
  [LENGTH - 0.03, ON_FRONT, HOME_OVER_Z],
  [ON_GABLE, FRONT - 0.03, HOME_OVER_Z],
  [ON_GABLE, INVERTER.y1 - 0.25, HOME_OVER_Z],
  [ON_GABLE, INVERTER.y1 - 0.25, INVERTER.z1],
];

/** A node's wire as drawn: the home wire goes over an AC-coupled battery's inverter. */
export const houseWireRoute = (node: HouseNode, layout: SceneLayout): Point[] =>
  node === "home" && layout.acBattery ? HOME_OVER_ROUTE : wireRoute(node, layout);
