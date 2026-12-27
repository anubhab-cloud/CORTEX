"use client";
import { useEffect, useState } from "react";
import type { SystemStatus } from "../../../../packages/contracts";
const base =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
export function Status() {
  const [status, set] = useState<SystemStatus | null>();
  useEffect(() => {
    let active = true,
      fetching = false,
      timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    function schedule() {
      clearTimeout(timer);
      if (active && !document.hidden) timer = setTimeout(refresh, 15000);
    }
    async function refresh(force = false) {
      if (!active || fetching || (document.hidden && !force)) return;
      fetching = true;
      try {
        const response = await fetch(base + "/system/status", {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(6000),
          ]),
        });
        const value = await response.json();
        if (
          !response.ok ||
          value.application !== "healthy" ||
          !["connected", "unavailable", "unconfigured"].includes(
            value.database,
          ) ||
          !["unconfigured", "disabled", "configured"].includes(value.ai)
        )
          throw Error();
        if (active)
          set((previous) =>
            previous?.application === value.application &&
            previous?.database === value.database &&
            previous?.ai === value.ai
              ? previous
              : value,
          );
      } catch {
        if (active) set(null);
      } finally {
        fetching = false;
        schedule();
      }
    }
    function visibility() {
      clearTimeout(timer);
      if (!document.hidden) void refresh();
    }
    document.addEventListener("visibilitychange", visibility);
    void refresh(true);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return (
    <div className="status" role="status">
      {status === undefined ? (
        <span className="animate-pulse">Checking API…</span>
      ) : !status ? (
        "API unavailable · Retrying…"
      ) : (
        <>
          API online · Database {status.database} · AI {status.ai}
        </>
      )}
    </div>
  );
}
