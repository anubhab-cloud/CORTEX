"use client";
import { useEffect, useState } from "react";
import { api, message, type Models } from "@/lib/api";

type Options = Models["TrialOptions"];
type Result = Models["TrialResult"];

export function PaymentTrial({ accountId }: { accountId: string }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<Options>("/payments/test/options", "GET", undefined, accountId)
      .then((v) => {
        if (active) setOptions(v);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [accountId]);
  async function act(action: "create" | "refresh") {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(
        await api<Result>(
          "/payments/test/checkout",
          "POST",
          { action },
          accountId,
        ),
      );
    } catch (e) {
      setError(message(e) + " Refresh status before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <h3>Payment sandbox</h3>
      <p>
        Admin test only. No money moves and study access does not change. Use
        test payment details only.
      </p>
      {options?.enabled ? (
        <>
          <p>
            Test amount:{" "}
            {new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: "INR",
            }).format((options.amount_paise ?? 0) / 100)}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void act("create")}
            >
              Prepare test checkout
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={busy}
              onClick={() => void act("refresh")}
            >
              Refresh status
            </button>
          </div>
        </>
      ) : (
        <p>
          {options
            ? "Not configured. Student features remain available."
            : !error
              ? "Checking configuration…"
              : ""}
        </p>
      )}
      <div role="status" aria-live="polite">
        {busy && "Checking Razorpay…"}
        {result?.status === "created" && result.checkout_url && (
          <a
            href={result.checkout_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Razorpay test checkout ↗
          </a>
        )}
        {result?.status === "not_created" && "No test checkout prepared today."}
        {result?.status === "paid" && "Test payment confirmed by Razorpay."}
        {(result?.status === "expired" || result?.status === "cancelled") &&
          "This trial link is no longer active."}
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
