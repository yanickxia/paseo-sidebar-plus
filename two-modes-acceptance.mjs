import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/home/yanick/codes/opensource/paseo/node_modules/playwright");
const HOME = "/tmp/opencode/sidebar-plus-host-e2e/mac-home";
const OTHER_HOME = "/tmp/opencode/sidebar-plus-host-e2e/desktop-home";
const OUT = "/tmp/opencode/sidebar-plus-host-e2e/evidence";
const results = [];
const record = (name, evidence) => results.push({ name, status: "passed", evidence });
const browser = await chromium.connectOverCDP("http://127.0.0.1:19229");
const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith("paseo://app/"));
if (!page) throw new Error("No Paseo page");
page.setDefaultTimeout(20_000);
const reloadPlugins = async () => {
  for (const home of [HOME, OTHER_HOME]) execFileSync("paseo", ["--home", home, "plugin", "reload", "sidebar-plus", "--json"], { stdio: "ignore" });
  await page.reload({ waitUntil: "domcontentloaded" });
};
const applyLegacy = async (grouping) => {
  const file = `${HOME}/plugin-settings/sidebar-plus/display.json`;
  const doc = JSON.parse(await fs.readFile(file, "utf8"));
  doc.values.grouping = grouping;
  await fs.writeFile(file, `${JSON.stringify(doc, null, 2)}\n`);
  await reloadPlugins();
};
const clickGroup = async (current, next) => {
  await page.getByRole("button", { name: `Group by: ${current}`, exact: true }).click();
  await page.getByRole("button", { name: `Group by: ${next}`, exact: true }).waitFor();
};
try {
  await reloadPlugins();
  for (const legacy of ["host", "label"]) {
    await applyLegacy(legacy);
    await page.getByRole("button", { name: "Group by: Project", exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Group by: Host", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Group by: Labels", exact: true }).count(), 0);
    await clickGroup("Project", "Status");
    await page.getByRole("button", { name: "Collapse Done", exact: true }).waitFor();
    await clickGroup("Status", "Project");
    record(`${legacy} 旧偏好安全回退到 Project`, `仅剩 Project 和 Status；不会命中已经移除的 by ${legacy}`);
  }

  await page.getByRole("button", { name: "Display preferences", exact: true }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Display preferences" });
  await dialog.waitFor();
  const modes = await dialog.locator('[role="radio"][aria-label^="Group by:"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")));
  assert.deepEqual(modes, ["Group by: Project", "Group by: Status"]);
  await dialog.getByRole("switch", { name: "Aggregate hosts", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/two-group-modes.png` });
  await Promise.all([
    dialog.getByRole("switch", { name: "Aggregate hosts", exact: true }).waitFor(),
    dialog.getByRole("radio", { name: "Host: Line 2", exact: true }).waitFor(),
  ]);
  record("Display preferences 仅保留 Project / Status", "两项分组与独立 Aggregate hosts 开关共存，Host 行字段仍可用");
} catch (error) {
  results.push({ name: "Project / Status only", status: "failed", evidence: error instanceof Error ? error.stack : String(error) });
  await page.screenshot({ path: `${OUT}/two-group-modes-failure.png` });
  process.exitCode = 1;
} finally {
  await fs.writeFile(`${OUT}/two-modes-acceptance.json`, `${JSON.stringify({ results }, null, 2)}\n`);
}
console.log(JSON.stringify({ results }, null, 2));
process.exit(process.exitCode ?? 0);
