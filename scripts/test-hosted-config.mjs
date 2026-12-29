import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { assertHostedApi } from "../apps/web/hosting-config.mjs";

const production = { VERCEL: "1", VERCEL_ENV: "production" };
const preview = { ...production, VERCEL_ENV: "preview" };
const valid = "https://api.cortex.example/api/v1";

test("local and vercel dev workflows do not require a remote API", () => {
  assert.doesNotThrow(() => assertHostedApi({}));
  assert.doesNotThrow(() =>
    assertHostedApi({ VERCEL: "1", VERCEL_ENV: "development" }),
  );
});

for (const env of [production, preview]) {
  test(`${env.VERCEL_ENV} requires an explicit valid API`, () => {
    for (const value of [
      undefined,
      "",
      "/api/v1",
      "//example.org/api/v1",
      "/api/v1/",
      "http://api.cortex.example/api/v1",
      "https://localhost/api/v1",
      "https://127.0.0.1/api/v1",
      "https://[::1]/api/v1",
      "https://api.cortex.example/api/v1/",
      "https://api.cortex.example",
      "https://example.org/api/v1?q=x",
      "https://example.org/api/v1#x",
      "https://user:private@example.org/api/v1",
      " https://api.cortex.example/api/v1",
    ]) {
      assert.throws(
        () => assertHostedApi({ ...env, NEXT_PUBLIC_API_BASE_URL: value }),
        /CORTEX hosted builds require NEXT_PUBLIC_API_BASE_URL/,
      );
    }
    assert.doesNotThrow(() =>
      assertHostedApi({ ...env, NEXT_PUBLIC_API_BASE_URL: valid }),
    );
  });
}

test("Vercel Services route the exact same-origin API before the web catch-all", () => {
  const config = JSON.parse(
    readFileSync(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  assert.equal(config.services.web.root, "apps/web");
  assert.equal(config.services.api.root, "apps/api");
  assert.equal(config.services.api.entrypoint, "app.main:app");
  assert.deepEqual(config.rewrites, [
    { source: "/api/(.*)", destination: { service: "api" } },
    { source: "/health", destination: { service: "api" } },
    { source: "/(.*)", destination: { service: "web" } },
  ]);
  for (const env of [production, preview]) {
    const services = { ...env, CORTEX_VERCEL_SERVICES: "1" };
    assert.doesNotThrow(() =>
      assertHostedApi({ ...services, NEXT_PUBLIC_API_BASE_URL: "/api/v1" }),
    );
    for (const value of [
      "",
      "/api/v1/",
      "//example.org/api/v1",
      "/other",
      "/api/v1?token=x",
    ]) {
      assert.throws(() =>
        assertHostedApi({ ...services, NEXT_PUBLIC_API_BASE_URL: value }),
      );
    }
  }
});
