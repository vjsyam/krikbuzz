import { existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fromApi } from "./environment.mjs";
if (!existsSync(".env")) copyFileSync(".env.example", ".env");
let file = readFileSync(".env", "utf8");
const current = fromApi("dotenv").parse(file);
function set(k, v) {
  const r = new RegExp("^" + k + "=.*$", "m");
  file = r.test(file) ? file.replace(r, k + "=" + v) : file + "\n" + k + "=" + v + "\n";
}
if (!current.JWT_SECRET || current.JWT_SECRET.startsWith("change-me-"))
  set("JWT_SECRET", randomBytes(48).toString("hex"));
if (!current.VAPID_PUBLIC_KEY && !current.VAPID_PRIVATE_KEY) {
  const pair = fromApi("web-push").generateVAPIDKeys();
  set("VAPID_PUBLIC_KEY", pair.publicKey);
  set("VAPID_PRIVATE_KEY", pair.privateKey);
} else if (!current.VAPID_PUBLIC_KEY || !current.VAPID_PRIVATE_KEY)
  console.warn("Incomplete VAPID pair, existing value preserved");
if (file !== readFileSync(".env", "utf8")) writeFileSync(".env", file, { mode: 0o600 });
console.log("Checked local .env without displaying credentials. No database mutations.");
