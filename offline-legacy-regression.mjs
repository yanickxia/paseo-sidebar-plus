import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/home/yanick/codes/opensource/paseo/node_modules/playwright");
const DESKTOP_HOME = "/tmp/opencode/sidebar-plus-host-e2e/desktop-home";
const MAC_HOME = "/tmp/opencode/sidebar-plus-host-e2e/mac-home";
const OUT = "/tmp/opencode/sidebar-plus-host-e2e/evidence";
const DESKTOP_PROJECT = '["srv_MoR-JbEgef_E","prj_1bbde812ad1e8a9d"]';
const MAC_PROJECT = '["srv_cWPzBeswBMsm","prj_fd715c00ae97239a"]';
const groupDocument = {
  version: 1,
  values: {
    groups: [{ id: "legacy-offline", name: "Legacy offline", color: null, icon: null, parentId: null }],
    membership: { [DESKTOP_PROJECT]: "legacy-offline", [MAC_PROJECT]: "legacy-offline" },
    projectOrder: [],
  },
};
const paseo = (home, args, quiet = false) =>
  execFileSync("paseo", ["--home", home, ...args], { encoding: "utf8", stdio: quiet ? "ignore" : "inherit" });
const browser = await chromium.connectOverCDP("http://127.0.0.1:19229");
const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith("paseo://app/"));
if (!page) throw new Error("No Paseo page");
page.setDefaultTimeout(20_000);
await fs.mkdir(`${DESKTOP_HOME}/plugin-settings/sidebar-plus`, { recursive: true });
await fs.writeFile(`${DESKTOP_HOME}/plugin-settings/sidebar-plus/groups.json`, `${JSON.stringify(groupDocument, null, 2)}\n`);
await fs.writeFile(`${MAC_HOME}/plugin-settings/sidebar-plus/groups.json`, `${JSON.stringify(groupDocument, null, 2)}\n`);
paseo(DESKTOP_HOME, ["plugin", "reload", "sidebar-plus", "--json"]);
paseo(MAC_HOME, ["plugin", "disable", "sidebar-plus", "--json"]);
await page.reload({ waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Group by: Project", exact: true }).waitFor();
await page.getByText("Legacy offline", { exact: true }).waitFor();
const project = page.locator('button[aria-label="Collapse project skills"]').filter({ hasText: /^skills\s*3$/ }).locator("xpath=../..");
await project.waitFor();
await page.screenshot({ path: `${OUT}/09-legacy-membership.png` });

paseo(MAC_HOME, ["daemon", "stop", "--json"]);
await page.waitForTimeout(800);
const offlineProject = page.locator('button[aria-label="Collapse project skills"]').filter({ hasText: /^skills\s*2$/ }).locator("xpath=../..");
await offlineProject.waitFor();
await offlineProject.getByRole("button", { name: "Project skills actions", exact: true }).click();
await page.getByRole("button", { name: "Move to group…", exact: true }).click();
await page.getByRole("radio", { name: "Ungrouped", exact: true }).click();
await page.waitForFunction(() => !document.body.textContent.includes("Move skills"));
const afterOffline = JSON.parse(await fs.readFile(`${DESKTOP_HOME}/plugin-settings/sidebar-plus/groups.json`, "utf8"));
assert.deepEqual(afterOffline.values.membership, {}, "Offline ungroup left a legacy alias behind");
await offlineProject.waitFor();

paseo(MAC_HOME, ["daemon", "start", "--json"]);
await page.getByRole("button", { name: "Open workspace Skills mac one", exact: true }).waitFor();
const afterReconnect = JSON.parse(await fs.readFile(`${DESKTOP_HOME}/plugin-settings/sidebar-plus/groups.json`, "utf8"));
assert.deepEqual(afterReconnect.values.membership, {}, "Reconnect resurrected canceled legacy membership");
await page.screenshot({ path: `${OUT}/10-offline-ungroup-persists.png` });
console.log(JSON.stringify({ status: "passed", offlineMembership: afterOffline.values.membership, reconnectedMembership: afterReconnect.values.membership }, null, 2));
process.exit(0);
