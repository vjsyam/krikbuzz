import "./environment.mjs";
import {
  extractIplSeriesFromCricbuzz,
  normalizeCricbuzzMatchList,
} from "../apps/api/dist/providers/cricbuzzProvider.js";
const {
  CRICBUZZ_API_KEY: key,
  CRICBUZZ_API_HOST: host = "cricbuzz-cricket.p.rapidapi.com",
  CRICBUZZ_API_BASE_URL: base = "https://cricbuzz-cricket.p.rapidapi.com",
} = process.env;
const expected = "cricbuzz-cricket.p.rapidapi.com";
const valid = host.trim() === expected && base.replace(/\/$/, "") === "https://" + expected;
const enabled = process.env.CRICKET_API_ENABLED !== "false" && process.env.CRICKET_PROVIDER !== "none";
console.log({
  keyPresent: !!key?.trim(),
  correctHost: valid,
  enabled,
  secondaryConfigured: process.env.CRICAPI_ENABLED === "true" && !!process.env.CRICAPI_KEY,
});
if (!enabled || !key?.trim() || !valid) process.exit(2);
let denied = false;
async function get(path) {
  if (denied) {
    console.log(path, "skipped after denial");
    return;
  }
  try {
    const r = await fetch("https://" + expected + path, {
      headers: { "x-rapidapi-host": expected, "x-rapidapi-key": key.trim() },
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    const body = await r.text();
    const category = r.ok
      ? "accessible"
      : r.status === 403
        ? /not subscribed|subscription required/i.test(body)
          ? "subscription required"
          : "forbidden"
        : r.status === 401
          ? "authentication"
          : r.status === 429
            ? "quota"
            : r.status === 404
              ? "route"
              : r.status >= 500
                ? "upstream"
                : "request";
    console.log(
      path,
      r.status,
      category,
      "quota remaining",
      r.headers.get("x-ratelimit-requests-remaining") ?? "unknown",
    );
    if (!r.ok) {
      process.exitCode = 1;
      denied = [401, 403, 429].includes(r.status);
      return;
    }
    return JSON.parse(body);
  } catch (e) {
    console.log(
      path,
      e.name === "TimeoutError"
        ? "timeout"
        : e instanceof SyntaxError
          ? "malformed response"
          : "transport error",
    );
    process.exitCode = 1;
  }
}
for (const f of ["live", "upcoming", "recent"]) {
  const data = await get("/matches/v1/" + f);
  if (data) console.log("normalized", f, normalizeCricbuzzMatchList(data, new Date().toISOString()).length);
}
const league = await get("/series/v1/league");
if (league) {
  const seasons = extractIplSeriesFromCricbuzz(league);
  console.log("IPL series count", seasons.length);
  const id = seasons[0]?.seriesId;
  if (id && /^\d+$/.test(id)) {
    await get("/series/v1/" + id);
    await get("/stats/v1/series/" + id + "/points-table");
    await get("/series/v1/" + id + "/squads");
  }
}
