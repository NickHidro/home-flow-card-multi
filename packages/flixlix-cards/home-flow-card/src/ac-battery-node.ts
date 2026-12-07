import { chargeLevel } from "@flixlix-cards/shared/utils/severity";
import {
  mdiBattery,
  mdiBatteryHigh,
  mdiBatteryLow,
  mdiBatteryMedium,
  mdiBatteryOutline,
} from "@mdi/js";
import { type HomeAssistant } from "custom-card-helpers";
import { type BatteryLook } from "./scene";
import { DEFAULT_STATE_OF_CHARGE_SEVERITY, type HouseAcBattery } from "./types";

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

/** How the AC-coupled battery's stack looks: its icon and its charge bar. */
export const acBatteryLook = (
  hass: HomeAssistant,
  battery: HouseAcBattery | undefined
): BatteryLook => {
  const raw = battery?.state_of_charge ? hass.states[battery.state_of_charge]?.state : undefined;
  const parsed = raw === undefined ? Number.NaN : Number.parseFloat(raw);
  const percent = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 100) : null;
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
