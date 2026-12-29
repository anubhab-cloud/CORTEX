import path from "node:path";
import { assertHostedApi } from "./hosting-config.mjs";

assertHostedApi();
export default {
  devIndicators: false,
  turbopack: { root: path.resolve(__dirname, "../..") },
};
