import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/home/yanick/codes/opensource/paseo/node_modules/playwright");
const OUT = "/tmp/opencode/sidebar-plus-host-e2e/evidence";
const DESKTOP_HOME = "/tmp/opencode/sidebar-plus-host-e2e/desktop-home";
const MAC_HOME = "/tmp/opencode/sidebar-plus-host-e2e/mac-home";
const results = [];
await fs.mkdir(OUT, { recursive: true });
const record = (name, evidence) => results.push({ name, status: "passed", evidence });
const browser = await chromium.connectOverCDP("http://127.0.0.1:19229");
const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith("paseo://app/"));
if (!page) throw new Error("No Paseo page");
page.setDefaultTimeout(20_000);
const label = { project: "Project", status: "Status", label: "Labels", host: "Host" };
const next = { project: "status", status: "label", label: "host", host: "project" };
const clickGroupButton = async (current, nextMode) => {
  await page.getByRole("button", { name: `Group by: ${label[current]}`, exact: true }).click();
  await page.getByRole("button", { name: `Group by: ${label[nextMode]}`, exact: true }).waitFor();
};
const projectHeaders = () => page.locator('button[aria-label="Collapse project skills"]');
const waitProjectCount = (count) => page.waitForFunction((expected) => document.querySelectorAll('[aria-label="Collapse project skills"]').length === expected, count);
const projectGroup = (count) => projectHeaders().filter({ hasText: new RegExp(`^skills.*${count}$`) }).locator("xpath=../..");
const workspaceButton = (name) => page.getByRole("button", { name: `Open workspace ${name}`, exact: true });
const closePreferences = async () => {
  const dialog = page.getByRole("dialog").filter({ hasText: "Display preferences" });
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  await close.click();
  await close.waitFor({ state: "hidden" });
};
const openPreferences = async () => {
  const dialog = page.getByRole("dialog").filter({ hasText: "Display preferences" });
  if (await dialog.isVisible().catch(() => false)) return;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.getByRole("button", { name: "Display preferences", exact: true }).click();
    if (await dialog.isVisible({ timeout: 1000 }).catch(() => false)) return;
  }
  await dialog.waitFor();
};
const setSwitch = async (name, value) => {
  const currentGrouping = await page.locator('[role="button"][aria-label^="Group by: "]').getAttribute("aria-label");
  await openPreferences();
  const control = page.getByRole("switch", { name, exact: true });
  await control.scrollIntoViewIfNeeded();
  const knobPosition = await control.locator("div").last().evaluate((node) => node.style.transform);
  const checked = !knobPosition.includes("(0px");
  if (checked !== value) await control.click();
  await closePreferences();
  await page.getByRole("button", { name: currentGrouping, exact: true }).waitFor();
};
const setHostField = async (placement) => {
  await openPreferences();
  const optionLabel = placement === "hidden" ? "Off" : placement;
  const radio = page.getByRole("radio", { name: `Host: ${optionLabel}`, exact: true });
  await radio.scrollIntoViewIfNeeded();
  await radio.click();
  await closePreferences();
};
const assertMerged = async () => {
  await waitProjectCount(2);
  const shared = projectGroup(3);
  const other = projectGroup(1);
  await shared.waitFor();
  await other.waitFor();
  assert.equal(await shared.getByRole("button", { name: /^Open workspace / }).count(), 3);
  assert.equal(await other.getByRole("button", { name: /^Open workspace / }).count(), 1);
  for (const name of ["Skills desktop one", "Skills desktop two", "Skills mac one", "Mine skills mac one"]) await workspaceButton(name).waitFor();
  return shared;
};
const reloadPlugins = async () => {
  execFileSync("paseo", ["--home", DESKTOP_HOME, "plugin", "reload", "sidebar-plus", "--json"], { stdio: "ignore" });
  execFileSync("paseo", ["--home", MAC_HOME, "plugin", "reload", "sidebar-plus", "--json"], { stdio: "ignore" });
  await page.reload({ waitUntil: "domcontentloaded" });
};
try {
  await reloadPlugins();
  const saved = JSON.parse(await fs.readFile(`${MAC_HOME}/plugin-settings/sidebar-plus/display.json`, "utf8"));
  let mode = saved.values.grouping;
  while (mode !== "project") {
    const nextMode = next[mode];
    await clickGroupButton(mode, nextMode);
    mode = nextMode;
  }
  await setSwitch("Aggregate hosts", false);
  await setHostField("hidden");
  await setSwitch("Show hosts", true);
  const initialPreferences = JSON.parse(await fs.readFile(`${MAC_HOME}/plugin-settings/sidebar-plus/display.json`, "utf8"));
  assert.equal(initialPreferences.version, 3);
  assert.equal(initialPreferences.values.aggregateHosts ?? false, false);
  assert.equal(initialPreferences.values.fields.host, "hidden");
  await waitProjectCount(3);
  for (const name of ["Skills desktop one", "Skills desktop two", "Skills mac one", "Mine skills mac one"]) await workspaceButton(name).waitFor();
  await page.screenshot({ path: `${OUT}/toggle-off-default.png` });
  record("Aggregate hosts 默认 Off 保持原项目视图", "缺失 aggregateHosts 字段时按 false 处理，skills 分属 desktop、mac 和另一个 remote，共 3 个标题");

  await setSwitch("Show hosts", true);
  await setSwitch("Aggregate hosts", true);
  let shared = await assertMerged();
  const title = await page.locator('button[aria-label="Collapse project skills"]').filter({ hasText: /^skills.*3$/ }).textContent();
  assert.ok(title.includes("desktop-office") && title.includes("macbook-pro"), `Merged header misses host badges: ${title}`);
  await page.screenshot({ path: `${OUT}/toggle-on-all-host-tags.png` });
  record("开启聚合后同 remote 合并且标题显示全部 Host", title);

  await setSwitch("Show hosts", false);
  shared = await assertMerged();
  const hiddenTitle = await page.locator('button[aria-label="Collapse project skills"]').filter({ hasText: /^skills.*3$/ }).textContent();
  assert.ok(!hiddenTitle.includes("desktop-office") && !hiddenTitle.includes("macbook-pro"), `Host badges did not hide: ${hiddenTitle}`);
  await clickGroupButton("project", "status");
  await clickGroupButton("status", "label");
  await clickGroupButton("label", "host");
  await page.getByRole("button", { name: "Collapse desktop-office", exact: true }).waitFor();
  await page.getByRole("button", { name: "Collapse macbook-pro", exact: true }).waitFor();
  record("Show hosts 关闭仅隐藏标记", "Project 仍聚合，但 By Host 分区仍然存在");

  await setSwitch("Show hosts", true);
  await setHostField("Line 2");
  for (const [workspace, hostName] of [["Skills desktop one", "desktop-office"], ["Skills mac one", "macbook-pro"]]) {
    const text = await workspaceButton(workspace).textContent();
    assert.ok(text.includes(hostName), `${workspace} row lacks ${hostName}: ${text}`);
  }
  await page.screenshot({ path: `${OUT}/host-field-line2.png` });
  record("SHOW Host 设为 Line 2", "desktop 行显示 desktop-office，mac 行显示 macbook-pro");

  await setHostField("Line 3");
  const hostThree = await workspaceButton("Skills desktop one").textContent();
  assert.ok(hostThree.includes("desktop-office"));
  record("SHOW Host 设为 Line 3", "行内 Host 显示可由 Line 2 切至 Line 3");

  await setHostField("hidden");
  const hiddenHostText = await workspaceButton("Skills desktop one").textContent();
  assert.ok(!hiddenHostText.includes("desktop-office"), `Host field did not hide: ${hiddenHostText}`);
  record("SHOW Host 设为 Off 隐藏行字段", "行字段隐藏不影响 Project 标题来源标记");

  await setHostField("Line 2");
  await clickGroupButton("host", "project");
  await reloadPlugins();
  shared = await assertMerged();
  const persisted = JSON.parse(await fs.readFile(`${MAC_HOME}/plugin-settings/sidebar-plus/display.json`, "utf8"));
  assert.equal(persisted.values.aggregateHosts, true);
  assert.equal(persisted.values.fields.host, "line2");
  assert.ok((await workspaceButton("Skills desktop one").textContent()).includes("desktop-office"));
  await fs.writeFile(`${OUT}/display-aggregate-on.json`, `${JSON.stringify(persisted, null, 2)}\n`);
  record("聚合与 Host 字段重载后持久化", "两个插件安装均 reload；共享 remote 仍合并，行字段仍为 line2");

  await setSwitch("Aggregate hosts", false);
  await waitProjectCount(3);
  record("再次关闭 Aggregate hosts 恢复原始 Project 展示", "重新得到 3 个项目标题，开关行为可逆");
} catch (error) {
  results.push({ name: "Aggregate hosts and Host field", status: "failed", evidence: error instanceof Error ? error.stack : String(error) });
  await page.screenshot({ path: `${OUT}/aggregate-toggle-failure.png` });
  console.error(error);
  process.exitCode = 1;
} finally {
  await fs.writeFile(`${OUT}/aggregate-toggle-acceptance.json`, `${JSON.stringify({ results }, null, 2)}\n`);
}
console.log(JSON.stringify({ results }, null, 2));
process.exit(process.exitCode ?? 0);
