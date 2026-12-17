import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const password = randomBytes(24).toString("hex");
const file = new URL("../apps/api/.env", import.meta.url);
const config = [
  "APP_ENV=development",
  "POSTGRES_PASSWORD=" + password,
  "DATABASE_URL=postgresql+psycopg://cortex:" +
    password +
    "@127.0.0.1:5432/cortex",
  "",
];
try {
  writeFileSync(file, config.join("\n"), { flag: "wx", mode: 0o600 });
  console.log("Created apps/api/.env for local Compose.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log(
    "Kept existing apps/api/.env. Check its database settings before using Compose.",
  );
}
