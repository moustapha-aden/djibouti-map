import { createContext, useContext } from "react";

import type { AsyncState } from "@/types/async";
import type { ParticipantProfile } from "@/types/contest";

export interface ParticipantContextValue {
  profile: AsyncState<ParticipantProfile>;
  /** Replaces the profile with the one returned by an action (team, reservation, consent). */
  setProfile: (profile: ParticipantProfile) => void;
  reload: () => void;
  /** Account id of the participant (also known offline, from the phone's cache). */
  userId: number | null;
  /** True when the API cannot be reached: the profile comes from the phone's cache. */
  offline: boolean;
}

export const ParticipantContext = createContext<ParticipantContextValue | null>(null);

/** Profile of the logged-in participant, inside /concours/participant. */
export function useParticipant(): ParticipantContextValue {
  const value = useContext(ParticipantContext);
  if (!value) throw new Error("useParticipant must be used inside <ParticipantShell>.");
  return value;
}
