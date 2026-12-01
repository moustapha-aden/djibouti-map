import { useCallback, useEffect, useState } from "react";

import { isAbortError, toError } from "@/lib/http";
import type { AsyncState } from "@/types/async";

/**
 * Runs an abortable async loader on mount and exposes its state.
 * The loader must be stable (module-level function or memoized); it runs again
 * when it changes or when `refreshKey` changes (e.g. a data version).
 */
export function useAsync<T>(loader: (signal: AbortSignal) => Promise<T>, refreshKey?: unknown) {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    loader(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: "success", data });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setState({ status: "error", error: toError(error) });
      },
    );

    return () => controller.abort();
  }, [loader, attempt, refreshKey]);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  return { state, reload };
}
