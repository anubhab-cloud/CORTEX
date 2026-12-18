"use client";
import { useEffect, useState } from "react";
import type { SystemStatus } from "../../../../packages/contracts";
const base =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
export function Status() {
  const [status, set] = useState<SystemStatus | null>();
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch(base + "/system/status", {
          cache: "no-store",
          signal: AbortSignal.timeout(6000),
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
        if (active) set(value);
      } catch {
        if (active) set(null);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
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
