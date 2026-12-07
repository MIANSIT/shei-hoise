// Headless-Chrome INP / long-animation-frame profiler over raw CDP (no deps).
// Usage: node .claude/skills/web-performance/inp-profile.mjs <baseUrl> <outJson> [cpuRate]
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [, , BASE = "http://localhost:3100", OUT = "inp.json", RATE = "4"] = process.argv;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const profileDir = mkdtempSync(join(tmpdir(), "inp-chrome-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForChrome() {
  for (let i = 0; i < 50; i++) {
    try { return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); }
  }
  throw new Error("chrome did not start");
}

const OBSERVER = `
  window.__perf = { loaf: [], events: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.loaf.push({
    start: Math.round(e.startTime), duration: Math.round(e.duration), blocking: Math.round(e.blockingDuration),
    style: Math.round(e.styleDuration ?? 0), layout: Math.round(e.layoutDuration ?? 0),
    scripts: e.scripts.map((s) => ({ dur: Math.round(s.duration), invoker: s.invoker, invokerType: s.invokerType,
      src: s.sourceURL, fn: s.sourceFunctionName, pos: s.sourceCharPosition,
      forced: Math.round(s.forcedStyleAndLayoutDuration ?? 0) })) }); })
    .observe({ type: "long-animation-frame", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__perf.events.push({
    name: e.name, start: Math.round(e.startTime), duration: e.duration,
    inputDelay: Math.round(e.processingStart - e.startTime),
    processing: Math.round(e.processingEnd - e.processingStart),
    presentation: Math.round(e.startTime + e.duration - e.processingEnd),
    target: e.target ? (e.target.getAttribute?.("aria-label") || e.target.tagName + "." + String(e.target.className).slice(0, 40)) : null }); })
    .observe({ type: "event", buffered: true, durationThreshold: 16 });
`;

async function run() {
  await waitForChrome();
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setCPUThrottlingRate", { rate: Number(RATE) });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: OBSERVER });

  const clickBy = async (js) => {
    const box = await evalJs(`(() => { const el = ${js}; if (!el) return null; el.scrollIntoView({block:"center"}); const r = el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    if (!box) return false;
    await sleep(600);
    const fresh = await evalJs(`(() => { const el = ${js}; const r = el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: fresh.x, y: fresh.y, button: "left", clickCount: 1 });
    await sleep(1500);
    return true;
  };
  const typeText = async (text) => { for (const ch of text) { await send("Input.dispatchKeyEvent", { type: "keyDown", text: ch, key: ch }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); await sleep(120); } await sleep(2000); };

  const waitToastGone = () => sleep(5000);
  const focusSearch = async () => {
    await clickBy(`[...document.querySelectorAll('button[aria-label]')].find(b => /search|খুঁজ/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().width > 0)`);
    const ok = await evalJs(`(() => { const i = [...document.querySelectorAll('input')].find(i => i.getBoundingClientRect().width > 0 && /search|খুঁজ/i.test(i.placeholder)); if (!i) return false; i.focus(); return document.activeElement === i; })()`);
    return ok;
  };
  const addToCartBtn = `[...document.querySelectorAll('button')].find(b => /^Add .* to cart$|add to cart|কার্টে যোগ/i.test((b.getAttribute('aria-label')||'') + ' ' + b.textContent) && b.getBoundingClientRect().width > 0 && !b.disabled)`;
  const scenarios = [
    { name: "home", path: "/pawfectbd", steps: [
      ["add-to-cart #1", () => clickBy(addToCartBtn)], ["wait", waitToastGone],
      ["add-to-cart #2", () => clickBy(addToCartBtn)], ["wait", waitToastGone],
      ["focus search", focusSearch],
      ["type search", () => typeText("cat food")],
    ]},
    { name: "shop", path: "/pawfectbd/shop", steps: [
      ["add-to-cart #1", () => clickBy(addToCartBtn)], ["wait", waitToastGone],
      ["add-to-cart #2", () => clickBy(addToCartBtn)], ["wait", waitToastGone],
    ]},
    { name: "product", path: "/pawfectbd/product/pramy-carnivore-tuna-with-chicken-in-gravy-70gm", steps: [
      ["add-to-cart", () => clickBy(addToCartBtn)], ["wait", waitToastGone],
    ]},
  ];

  const results = [];
  for (const sc of scenarios) {
    await send("Page.navigate", { url: BASE + sc.path });
    await sleep(9000); // load + hydration + idle at throttled CPU
    const loadPerf = await evalJs(`JSON.stringify(window.__perf)`);
    const loadCount = JSON.parse(loadPerf).loaf.length;
    const stepLog = [];
    for (const [label, fn] of sc.steps) { const t = await evalJs("performance.now()"); const ok = await fn(); stepLog.push({ label, at: Math.round(t), ok: ok !== false }); }
    const perf = JSON.parse(await evalJs(`JSON.stringify(window.__perf)`));
    results.push({ scenario: sc.name, loadLoafCount: loadCount, steps: stepLog, ...perf });
    console.error(`${sc.name}: ${perf.loaf.length} LoAFs (${loadCount} during load), ${perf.events.length} slow events`);
  }
  writeFileSync(OUT, JSON.stringify(results, null, 1));
  ws.close();
}

run().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => chrome.kill());
