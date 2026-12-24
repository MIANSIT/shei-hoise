// Renders cover.html and profile.html to PNG, inlining public/logo-dark.svg
// where each page says MARK. Needs playwright-core and Google Chrome.
const path = require("path");
const fs = require("fs");
const { chromium } = require(process.env.PW || "playwright-core");
const here = __dirname;
const mark = fs.readFileSync(path.join(here, "../../../public/logo-dark.svg"), "utf8");
(async () => {
  const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  for (const [name, w, h] of [["cover", 1640, 624], ["profile", 1080, 1080]]) {
    const html = fs.readFileSync(path.join(here, `${name}.html`), "utf8").replace("MARK", mark);
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(here, `${name}.png`) });
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
