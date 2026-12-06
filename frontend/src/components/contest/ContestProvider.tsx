"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";

import { useAsync } from "@/hooks/useAsync";
import { ContestContext, type ContestContextValue } from "@/hooks/useContest";
import { getContestConfig } from "@/services/contestService";
import type { SimulatedSms } from "@/types/contest";

export function ContestProvider({ children }: { children: ReactNode }) {
  const { state: config, reload: reloadConfig } = useAsync(getContestConfig);
  const [simulatedSms, setSimulatedSms] = useState<SimulatedSms | null>(null);

  const showSimulatedSms = useCallback((sms: SimulatedSms) => setSimulatedSms(sms), []);
  const dismissSimulatedSms = useCallback(() => setSimulatedSms(null), []);

  const value = useMemo<ContestContextValue>(
    () => ({ config, reloadConfig, simulatedSms, showSimulatedSms, dismissSimulatedSms }),
    [config, reloadConfig, simulatedSms, showSimulatedSms, dismissSimulatedSms],
  );

  return <ContestContext.Provider value={value}>{children}</ContestContext.Provider>;
}
