import type { components } from "../../../../packages/contracts/api";
export type Models = components["schemas"];
export type Profile = Models["Profile"];
export type Topic = Models["Topic"];
export type Snapshot = {
  account: Models["Account"];
  profile: Profile | null;
  catalog: Models["Catalog"];
  dashboard: Models["Dashboard"];
};
export const base =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
export class ApiError extends Error {
  constructor(
    public status: number,
    detail?: string,
  ) {
    super(
      detail && detail !== "Request failed"
        ? detail
        : ((
            {
              401: "Check your credentials or recovery code.",
              403: "Access denied. Check the site address.",
              409: "Record already exists. Refresh or sign in.",
              422: "Check your entries and try again.",
              429: "Too many attempts. Wait one minute.",
              404: "This item is unavailable.",
            } as Record<number, string>
          )[status] ?? "Service unavailable. Please retry."),
    );
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  account?: string,
): Promise<T> {
  const res = await fetch(base + path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: {
      "X-Cortex": "web",
      "Content-Type": "application/json",
      ...(account ? { "X-Account": account } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    let detail: string | undefined;
    try {
      const body = (await res.json()) as { message?: unknown };
      if (typeof body?.message === "string" && body.message.trim()) {
        detail = body.message.trim();
      }
    } catch {
      detail = undefined;
    }
    throw new ApiError(res.status, detail);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
export const message = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : "Could not reach CORTEX. Check your connection.";
