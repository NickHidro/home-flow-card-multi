import { type ChargeLevel } from "@flixlix-cards/shared/utils/severity";
import { box, face, type Face, type Point, type Shape } from "./geometry";
import { type HouseNode } from "@flixlix-cards/shared/card-state";
import {
  type BatteryLook,
  FRONT,
  INVERTER,
  LENGTH,
  ON_FRONT,
  ON_GABLE,
  OUTLET_X,
  type SceneGroup,
  type SceneLayout,
  wireRoute,
} from "./scene";

/**
 * An AC-coupled battery, such as a FoxESS stack: a cabinet standing on four short feet on the
 * ground against the gable, left of the inverter. A taller control module sits on top of four
 * battery modules. Its front looks along x, as the wall battery's does, and carries the icon, the
 * control module's connector window and the charge bar. It is as tall as the wall battery and
 * reaches the inverter's top, so the home wire goes over it.
 */
export const AC_STACK = {
  x1: LENGTH + 0.62,
  y0: 6.15,
  y1: 7.65,
  feet: 0.13,
  module: 0.6,
  modules: 4,
  control: 0.68,
} as const;
const BODY_Z = AC_STACK.feet;
export const AC_STACK_TOP = BODY_Z + AC_STACK.modules * AC_STACK.module + AC_STACK.control;
const FRONT_X = AC_STACK.x1 + 0.01;
const SEAM = 0.025;

type Strip = { y0: number; y1: number; z0: number; z1: number };
const SOC_STRIP: Strip = {
  y0: AC_STACK.y1 - 0.42,
  y1: AC_STACK.y1 - 0.24,
  z0: BODY_Z + 0.16,
  z1: BODY_Z + AC_STACK.modules * AC_STACK.module - 0.12,
};

const onFront = (y: number, z: number, offset = 0): Point => [FRONT_X + offset, y, z];
const rect = (fill: string, { y0, y1, z0, z1 }: Strip, offset = 0): Face =>
  face(
    fill,
    onFront(y0, z0, offset),
    onFront(y1, z0, offset),
    onFront(y1, z1, offset),
    onFront(y0, z1, offset)
  );

/** A charge bar on the front, filled from the bottom to `soc` in [0, 1]. */
const chargeBar = (soc: number | null, level?: ChargeLevel): Face[] => {
  const top = SOC_STRIP.z0 + (SOC_STRIP.z1 - SOC_STRIP.z0) * Math.min(Math.max(soc ?? 0, 0), 1);
  return [
    rect("soc-track", SOC_STRIP),
    ...(soc === null
      ? []
      : [rect(level ? `soc-${level}` : "soc", { ...SOC_STRIP, z1: top }, 0.01)]),
  ];
};

/** The four feet, inset from the corners; the back two mostly hide behind the front two. */
const feet = (): Face[] => {
  const size = 0.1;
  const inset = 0.08;
  const xs = [LENGTH + inset, AC_STACK.x1 - inset - size];
  const ys = [AC_STACK.y0 + inset, AC_STACK.y1 - inset - size];
  const fills = { top: "track", front: "track", side: "track" };
  return xs.flatMap((x) => ys.flatMap((y) => box([x, y, 0], [size, size, AC_STACK.feet], fills)));
};

/** The seams between the modules, on the front and on the visible end. */
const seams = (): Face[] => {
  const depth = AC_STACK.x1 - LENGTH;
  return Array.from({ length: AC_STACK.modules }, (_, i) => {
    const z = BODY_Z + (i + 1) * AC_STACK.module;
    return [
      rect("track", { y0: AC_STACK.y0, y1: AC_STACK.y1, z0: z - SEAM / 2, z1: z + SEAM / 2 }),
      face(
        "track",
        [LENGTH, AC_STACK.y1 + 0.01, z - SEAM / 2],
        [LENGTH + depth, AC_STACK.y1 + 0.01, z - SEAM / 2],
        [LENGTH + depth, AC_STACK.y1 + 0.01, z + SEAM / 2],
        [LENGTH, AC_STACK.y1 + 0.01, z + SEAM / 2]
      ),
    ];
  }).flat();
};

const acBattery = ({ icon, soc, level }: BatteryLook): Shape[] => {
  const controlZ = BODY_Z + AC_STACK.modules * AC_STACK.module;
  return [
    ...feet(),
    ...box(
      [LENGTH, AC_STACK.y0, BODY_Z],
      [AC_STACK.x1 - LENGTH, AC_STACK.y1 - AC_STACK.y0, AC_STACK_TOP - BODY_Z]
    ),
    ...seams(),
    // the control module's connector window, at its right end
    rect("soc-track", {
      y0: AC_STACK.y0 + 0.12,
      y1: AC_STACK.y0 + 0.4,
      z0: controlZ + 0.14,
      z1: AC_STACK_TOP - 0.1,
    }),
    {
      kind: "icon",
      face: "gable",
      at: onFront(AC_STACK.y0 + 0.95, controlZ + AC_STACK.control / 2),
      size: 0.55,
      path: icon,
    },
    ...chargeBar(soc, level),
  ];
};

/** The AC-coupled battery's cabinet. */
export const acFixtures = (look: BatteryLook): SceneGroup[] => [
  { node: "ac_battery", shapes: acBattery(look) },
];

/** Where the AC-coupled battery's wire runs along the wall, below its cabinet's top. */
const AC_WIRE_Z = 1.3;
/** It rises into the inverter's bottom beside the grid cable, on the side towards the battery. */
const AC_RISE_Y = INVERTER.y1 - 0.2;

/**
 * The AC-coupled battery's wire: out of its cabinet's hidden end, along the wall and up into the
 * inverter's bottom, which stands for the switchboard. A plain track until stage 3 gives it power.
 */
export const AC_ROUTE: Point[] = [
  [ON_GABLE, AC_STACK.y0, AC_WIRE_Z],
  [ON_GABLE, AC_RISE_Y, AC_WIRE_Z],
  [ON_GABLE, AC_RISE_Y, INVERTER.z0],
];

/** Where the home wire runs over the battery, under the eave. */
export const HOME_OVER_Z = 3.95;
/** The outlet's top, 3.35 up the front wall. */
const OUTLET_TOP = 3.35;

/**
 * With an AC-coupled battery the home wire leaves the inverter's top beside the solar wire, runs
 * along the gable over the battery, round the front corner and down into the outlet's top.
 */
const HOME_OVER_ROUTE: Point[] = [
  [OUTLET_X, ON_FRONT, OUTLET_TOP],
  [OUTLET_X, ON_FRONT, HOME_OVER_Z],
  [LENGTH - 0.03, ON_FRONT, HOME_OVER_Z],
  [ON_GABLE, FRONT - 0.03, HOME_OVER_Z],
  [ON_GABLE, INVERTER.y1 - 0.25, HOME_OVER_Z],
  [ON_GABLE, INVERTER.y1 - 0.25, INVERTER.z1],
];

/** A node's wire as drawn: the home wire goes over an AC-coupled battery. */
export const houseWireRoute = (node: HouseNode, layout: SceneLayout): Point[] =>
  node === "home" && layout.acBattery ? HOME_OVER_ROUTE : wireRoute(node, layout);
