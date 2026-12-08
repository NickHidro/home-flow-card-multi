import localize from "@flixlix-cards/shared/i18n";
import { defaultValues } from "@flixlix-cards/shared/utils/get-default-config";
import { DEFAULT_STATE_OF_CHARGE_SEVERITY, type HomeFlowMode } from "../types";
import { baseUnit } from "./schema";

/** Over a period, an empty expected range has the pulses share out what was supplied. */
const expectedValueDefaults = (mode: HomeFlowMode | undefined) =>
  mode === "energy"
    ? {
        min_expected_value: localize("editor.relative_to_total"),
        max_expected_value: localize("editor.relative_to_total"),
      }
    : {
        min_expected_value: `${defaultValues.minExpectedPower} W`,
        max_expected_value: `${defaultValues.maxExpectedPower} W`,
      };

/** What an empty field falls back to, shown under it. */
export const fieldDefaults = (mode: HomeFlowMode | undefined): Record<string, string> => ({
  min_flow_rate: `${defaultValues.minFlowRate} s`,
  max_flow_rate: `${defaultValues.maxFlowRate} s`,
  ...expectedValueDefaults(mode),
  base_decimals: String(defaultValues.baseDecimals),
  kilo_decimals: String(defaultValues.kiloDecimals),
  kilo_threshold: `${defaultValues.kiloThreshold} ${baseUnit(mode)}`,
  mega_decimals: "2",
  mega_threshold: `${defaultValues.megaThreshold} ${baseUnit(mode)}`,
  red: `${DEFAULT_STATE_OF_CHARGE_SEVERITY.red} %`,
  yellow: `${DEFAULT_STATE_OF_CHARGE_SEVERITY.yellow} %`,
  state_alert: "on",
  state_of_charge_decimals: "0",
  wire_width: "1×",
  two_way_value_size: "1×",
  state_of_charge_position: localize("editor.state_of_charge_position_below_value"),
  status: localize("editor.heat_pump_status_state"),
  mode: localize("editor.mode_power"),
});
