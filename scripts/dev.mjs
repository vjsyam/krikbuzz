import "./environment.mjs";
import { spawn } from "node:child_process";
const children = [];
function launch(entry, args = [], extra = {}) {
  const child = spawn(process.execPath, [entry, ...args], {
    env: { ...process.env, ...extra },
    stdio: "inherit",
    windowsHide: true,
  });
  children.push(child);
  child.once("exit", (code) => {
    for (const p of children) if (p !== child) p.kill();
    process.exitCode = code ?? 1;
  });
}
launch("apps/api/node_modules/tsx/dist/cli.mjs", ["watch", "apps/api/src/index.ts"]);
launch("apps/api/node_modules/tsx/dist/cli.mjs", ["watch", "apps/api/src/worker.ts"]);
launch(
  "apps/web/node_modules/next/dist/bin/next",
  ["dev", "apps/web", "-p", process.env.WEB_PORT || "3000"],
  { NODE_ENV: "development" },
);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => children.forEach((p) => p.kill()));
