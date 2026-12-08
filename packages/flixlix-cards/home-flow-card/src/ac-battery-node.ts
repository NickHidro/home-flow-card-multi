import {
  type AcBatteryReading,
  type EntityReader,
  type HouseWire,
  type UnitFamily,
} from "@flixlix-cards/shared/card-state";
import { translate } from "@flixlix-cards/shared/i18n";
import { chargeLevel } from "@flixlix-cards/shared/utils/severity";
import {
  mdiBattery,
  mdiBatteryHigh,
  mdiBatteryLow,
  mdiBatteryMedium,
  mdiBatteryOutline,
} from "@mdi/js";
import { type HomeAssistant } from "custom-card-helpers";
import { type Label, type LabelStatus } from "./labels";
import { type BatteryLook } from "./scene";
import { DEFAULT_STATE_OF_CHARGE_SEVERITY, type FlowConfig, type HouseAcBattery } from "./types";

/** The entities the AC-coupled battery reads, so the card redraws when they change. */
export const acBatteryEntities = (battery: HouseAcBattery | undefined): string[] => {
  const entity = battery?.entity;
  const power = typeof entity === "string" ? [entity] : [entity?.consumption, entity?.production];
  return [...power, battery?.state_of_charge].filter((id): id is string => Boolean(id));
};

/** The stack's icon by its charge, as the main battery's dynamic icon goes. */
const iconOf = (percent: number | null) => {
  if (percent === null) {
    return mdiBattery;
  }
  if (percent >= 70) {
    return mdiBatteryHigh;
  }
  if (percent >= 35) {
    return mdiBatteryMedium;
  }
  return percent > 10 ? mdiBatteryLow : mdiBatteryOutline;
};

/** Its state of charge in %, or null without a number. */
export const acBatteryCharge = (
  hass: HomeAssistant,
  battery: HouseAcBattery | undefined
): number | null => {
  const raw = battery?.state_of_charge ? hass.states[battery.state_of_charge]?.state : undefined;
  const parsed = raw === undefined ? Number.NaN : Number.parseFloat(raw);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 100) : null;
};

/** How the AC-coupled battery's stack looks: its icon and its charge bar. */
export const acBatteryLook = (
  hass: HomeAssistant,
  battery: HouseAcBattery | undefined
): BatteryLook => {
  const percent = acBatteryCharge(hass, battery);
  return {
    icon: iconOf(percent),
    soc: percent === null ? null : percent / 100,
    level:
      percent === null
        ? undefined
        : chargeLevel(
            percent,
            battery?.state_of_charge_severity ?? DEFAULT_STATE_OF_CHARGE_SEVERITY
          ),
  };
};

const positive = (value: number) => Math.max(value, 0);

type Directions = Pick<AcBatteryReading, "into" | "outOf">;

/**
 * A single sensor's two directions: positive while it discharges live, or while it charges over
 * an energy period, as the main battery's reads; `invert_state` swaps them.
 */
const fromSigned = (value: number | null, invert: boolean, family: UnitFamily): Directions => {
  if (value === null) {
    return { into: null, outOf: null };
  }
  const signed = invert ? -value : value;
  const [forward, backward] = [positive(signed), positive(-signed)];
  return family === "power"
    ? { into: backward, outOf: forward }
    : { into: forward, outOf: backward };
};

/** A pair reads `production` as charge and `consumption` as discharge. */
const directionsOf = (
  entity: NonNullable<HouseAcBattery["entity"]>,
  read: EntityReader,
  battery: HouseAcBattery,
  family: UnitFamily
): Directions =>
  typeof entity === "string"
    ? fromSigned(read(entity), Boolean(battery.invert_state), family)
    : { into: read(entity.production), outOf: read(entity.consumption) };

/** None below the tolerance, as the shared pipeline treats the other nodes. */
const tolerated = (value: number | null, tolerance = 0) => {
  if (value === null) {
    return null;
  }
  const power = positive(value);
  return power < tolerance ? 0 : power;
};

/**
 * What ran into and out of the battery, read as the main battery's entity is. Without a power
 * entity its wire is still drawn, as an idle track.
 */
export const acBatteryReading = (
  battery: HouseAcBattery | undefined,
  read: EntityReader,
  family: UnitFamily
): AcBatteryReading | undefined => {
  if (!battery?.entity) {
    return battery && { into: null, outOf: null };
  }
  const { into, outOf } = directionsOf(battery.entity, read, battery, family);
  return {
    into: tolerated(into, battery.display_zero_tolerance),
    outOf: tolerated(outOf, battery.display_zero_tolerance),
    unit_of_measurement: battery.unit_of_measurement,
    decimals: battery.decimals,
  };
};

/** The card's AC-coupled battery as its card state counts it in the home's balance. */
export const homeAcBattery = (config: FlowConfig, read: EntityReader) =>
  acBatteryReading(config.ac_battery, read, config.mode === "energy" ? "energy" : "power");

/** What it is doing now; over an energy period it may have done both. */
const directionOf = (family: UnitFamily, wire: HouseWire) => {
  if (family === "energy" || wire.power === 0) {
    return undefined;
  }
  return wire.intoInverter ? "discharging" : "charging";
};

/** Its state of charge and direction, as the main battery's status line shows them. */
const statusOf = (
  charge: number | null,
  decimals: number,
  direction: ReturnType<typeof directionOf>,
  language: string
): LabelStatus | undefined => {
  const figure = charge === null ? undefined : { value: charge, decimals, suffix: " %" };
  const word = direction ? translate(`card.battery.${direction}`, language) : "";
  return figure || direction ? { figure, direction, word } : undefined;
};

/**
 * Its power with its state of charge and direction under it, as the main battery's label shows
 * them; a value per lane while it ran both ways over a period.
 */
export const acBatteryLabel = (
  hass: HomeAssistant,
  family: UnitFamily,
  wires: HouseWire[],
  battery: HouseAcBattery | undefined,
  language: string
): Label | undefined => {
  const own = wires.filter((wire) => wire.node === "ac_battery");
  const [wire] = own;
  if (!battery || !wire) {
    return undefined;
  }
  const lanes = own.length > 1 ? own.map(({ reading, color }) => ({ reading, color })) : undefined;
  return {
    node: "ac_battery",
    reading: battery.entity ? wire.reading : null,
    ...(lanes ? { lanes } : {}),
    // until the editor brings a word of its own, "Battery" in the user's language
    name: battery.name ?? translate("card.label.ac_battery", language),
    status: statusOf(
      acBatteryCharge(hass, battery),
      battery.state_of_charge_decimals ?? 0,
      directionOf(family, wire),
      language
    ),
    // no actions of its own: a tap opens its charge, or its power, as clickable_entities allows
    actions: { tap_action: undefined },
    entity: battery.state_of_charge ?? acBatteryEntities(battery)[0],
  };
};
