import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/home/yanick/codes/opensource/paseo/node_modules/playwright");
const HOME = "/tmp/opencode/sidebar-plus-host-e2e/desktop-home";
const OUT = "/tmp/opencode/sidebar-plus-host-e2e/evidence";
const results = [];
await fs.mkdir(OUT, { recursive: true });
const record = (name, evidence) => results.push({ name, status: "passed", evidence });
const browser = await chromium.connectOverCDP("http://127.0.0.1:19229");
const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith("paseo://app/"));
if (!page) throw new Error("No Paseo page");
page.setDefaultTimeout(20_000);
const clickGroupButton = async (current, next) => {
  await page.getByRole("button", { name: `Group by: ${current}`, exact: true }).click();
  await page.getByRole("button", { name: `Group by: ${next}`, exact: true }).waitFor();
};
const createGroup = async (mode, name, file) => {
  await page.getByRole("button", { name: "New group", exact: true }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "New group" });
  await dialog.getByLabel("Group name").fill(name);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Group by: Project", exact: true }).waitFor();
  await page.getByRole("button", { name: `Collapse group ${name}`, exact: true }).waitFor();
  await dialog.waitFor({ state: "hidden" });
  await page.screenshot({ path: `${OUT}/${file}.png` });
  record(`${mode} 模式创建 New group`, `${mode} 的工具栏按钮可用，保存后切回 Project 并显示 ${name}`);
};

try {
  const back = page.getByRole("button", { name: "Back", exact: true });
  if (await back.isVisible().catch(() => false)) await back.click();
  await page.getByRole("button", { name: "Group by: Project", exact: true }).waitFor();
  await clickGroupButton("Project", "Status");
  await page.getByRole("button", { name: "New group", exact: true }).waitFor();
  await page.screenshot({ path: `${OUT}/bug-status-new-group-visible.png` });
  await createGroup("Status", "Status group", "bug-status-group-created");

  await clickGroupButton("Project", "Status");
  await clickGroupButton("Status", "Labels");
  await page.getByRole("button", { name: "New group", exact: true }).waitFor();
  await createGroup("Labels", "Labels group", "bug-labels-group-created");

  await clickGroupButton("Project", "Status");
  await clickGroupButton("Status", "Labels");
  await clickGroupButton("Labels", "Host");
  await page.getByRole("button", { name: "New group", exact: true }).waitFor();
  await createGroup("Host", "Host group", "bug-host-group-created");

  await clickGroupButton("Project", "Status");
  await page.getByRole("button", { name: "New group", exact: true }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "New group" });
  await dialog.getByLabel("Group name").fill("Canceled group");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Group by: Status", exact: true }).waitFor();
  record("取消 New group 不改变分组模式", "从 Status 打开并取消后仍停留 Status");

  const groups = JSON.parse(await fs.readFile(`${HOME}/plugin-settings/sidebar-plus/groups.json`, "utf8"));
  const names = groups.values.groups.map((group) => group.name);
  for (const name of ["Status group", "Labels group", "Host group"]) assert.ok(names.includes(name), `${name} not persisted`);
  assert.ok(!names.includes("Canceled group"), "Canceled group was incorrectly persisted");
  await fs.writeFile(`${OUT}/new-group-acceptance.json`, `${JSON.stringify({ results, groupNames: names }, null, 2)}\n`);
  console.log(JSON.stringify({ results, groupNames: names }, null, 2));
} catch (error) {
  results.push({ name: "New group regression", status: "failed", evidence: error instanceof Error ? error.stack : String(error) });
  await page.screenshot({ path: `${OUT}/new-group-failure.png` });
  console.error(error);
  process.exitCode = 1;
} finally {
  await fs.writeFile(`${OUT}/new-group-acceptance.json`, `${JSON.stringify({ results }, null, 2)}\n`);
}
process.exit(process.exitCode ?? 0);
