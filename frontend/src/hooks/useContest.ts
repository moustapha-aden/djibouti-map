import { createContext, useContext } from "react";

import type { AsyncState } from "@/types/async";
import type { ContestConfig, SimulatedSms } from "@/types/contest";

export interface ContestContextValue {
  config: AsyncState<ContestConfig>;
  reloadConfig: () => void;
  /** Last SMS "sent" in simulation mode, shown at the top of the screen. */
  simulatedSms: SimulatedSms | null;
  /** Called with the `simulated_sms` of an API answer (login code, parental consent code). */
  showSimulatedSms: (sms: SimulatedSms) => void;
  dismissSimulatedSms: () => void;
}

export const ContestContext = createContext<ContestContextValue | null>(null);

/** Configuration of the contest and the simulated SMS banner of the /patrimoine pages. */
export function useContest(): ContestContextValue {
  const value = useContext(ContestContext);
  if (!value) throw new Error("useContest must be used inside <ContestProvider>.");
  return value;
}
