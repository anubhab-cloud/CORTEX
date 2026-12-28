import assert from "node:assert/strict";
import { test } from "node:test";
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
