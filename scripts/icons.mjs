import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
try {
  const page = await browser.newPage();
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      "<style>body{margin:0;background:#080d14}svg{display:block;width:100%}</style>" +
        readFileSync("apps/web/public/icon.svg", "utf8"),
    );
    await page.screenshot({ path: "apps/web/public/icon-" + size + ".png" });
  }
} finally {
  await browser.close();
}
