import { createRequire } from "node:module";
export const fromApi = createRequire(new URL("../apps/api/package.json", import.meta.url));
fromApi("dotenv").config();
