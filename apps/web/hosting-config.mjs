// Vercel embeds NEXT_PUBLIC_* in the client at build time. Fail rather than
// ship a hosted frontend that talks to the visitor's localhost.
export function assertHostedApi(env = process.env) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV === "development") return;
  const error = () =>
    new Error(
      "CORTEX hosted builds require NEXT_PUBLIC_API_BASE_URL: a public HTTPS API URL ending in /api/v1 (no trailing slash, credentials, query, or fragment), or exact /api/v1 with CORTEX_VERCEL_SERVICES=1. See docs/DEPLOYMENT.md.",
    );
  const value = env.NEXT_PUBLIC_API_BASE_URL;
  if (!value || value !== value.trim()) throw error();
  // Only the explicit Services deployment may use the shared-origin route.
  // Never accept an arbitrary relative URL or fall back to visitor localhost.
  if (value === "/api/v1" && env.CORTEX_VERCEL_SERVICES === "1") return;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw error();
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" ||
    url.pathname !== "/api/v1" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    host.startsWith("127.") ||
    host === "[::1]" ||
    host === "[::]"
  ) {
    throw error();
  }
  // Reject normalizing URL spellings (encoded paths, separators or blank
  // query/fragment markers) as the client concatenates this exact string.
  if (url.href !== value) throw error();
}
