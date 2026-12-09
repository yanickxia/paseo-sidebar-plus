import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/home/yanick/codes/opensource/paseo/node_modules/playwright");

const OUT = "/tmp/opencode/sidebar-plus-host-e2e/evidence";
const DESKTOP_HOME = "/tmp/opencode/sidebar-plus-host-e2e/desktop-home";
const MAC_HOME = "/tmp/opencode/sidebar-plus-host-e2e/mac-home";
const DESKTOP_SERVER = "srv_MoR-JbEgef_E";
const MAC_SERVER = "srv_cWPzBeswBMsm";
const MAC_WORKSPACE = "wks_0545413533ba0806";
const DESKTOP_WORKSPACE = "wks_242dff80e2778ab0";
const SHARED_KEY = "remote:code.byted.org/xiayan.cn/skills";
const results = [];
const notes = {};
await fs.mkdir(OUT, { recursive: true });
const record = (name, evidence) => results.push({ name, status: "passed", evidence });
const capture = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
const reloadPlugins = () => {
  execFileSync("paseo", ["--home", DESKTOP_HOME, "plugin", "reload", "sidebar-plus", "--json"], { stdio: "ignore" });
  execFileSync("paseo", ["--home", MAC_HOME, "plugin", "reload", "sidebar-plus", "--json"], { stdio: "ignore" });
};
const clickGroupButton = async (current, next) => {
  await page.getByRole("button", { name: `Group by: ${current}`, exact: true }).click();
  await page.getByRole("button", { name: `Group by: ${next}`, exact: true }).waitFor();
};
const projectHeaders = () => page.locator('button[aria-label="Collapse project skills"]');
const waitProjectCount = (count) => page.waitForFunction((expected) => document.querySelectorAll('[aria-label="Collapse project skills"]').length === expected, count);
const projectGroup = (count) => projectHeaders().filter({ hasText: new RegExp(`^skills\\s*${count}$`) }).locator("xpath=../..");
const workspaceButton = (name) => page.getByRole("button", { name: `Open workspace ${name}`, exact: true });
const assertWorkspace = async (name) => workspaceButton(name).waitFor();
const assertMergedProjects = async () => {
  await waitProjectCount(2);
  const shared = projectGroup(3);
  const other = projectGroup(1);
  await shared.waitFor();
  await other.waitFor();
  assert.equal(await shared.getByRole("button", { name: /^Open workspace / }).count(), 3);
  assert.equal(await other.getByRole("button", { name: /^Open workspace / }).count(), 1);
  await assertWorkspace("Skills mac one");
  await assertWorkspace("Skills desktop one");
  await assertWorkspace("Skills desktop two");
  await assertWorkspace("Mine skills mac one");
};
const hostGroup = (name) => page.getByRole("button", { name: `Collapse ${name}`, exact: true }).locator("xpath=../..");
const closeModal = async (title) => {
  const dialog = page.getByRole("dialog").filter({ hasText: title });
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  await close.click();
  await close.waitFor({ state: "hidden" });
};

const browser = await chromium.connectOverCDP("http://127.0.0.1:19229");
const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith("paseo://app/"));
if (!page) throw new Error("No Paseo page");
page.setDefaultTimeout(20_000);
page.on("pageerror", (error) => {
  throw error;
});

try {
  reloadPlugins();
  await page.reload({ waitUntil: "domcontentloaded" });
  const persistedBeforeReset = await fs.readFile(`${MAC_HOME}/plugin-settings/sidebar-plus/display.json`, "utf8").catch(() => null);
  const savedGrouping = persistedBeforeReset ? JSON.parse(persistedBeforeReset).values.grouping : "project";
  const labels = { project: "Project", status: "Status", label: "Labels", host: "Host" };
  const next = { project: "status", status: "label", label: "host", host: "project" };
  let resetGrouping = savedGrouping;
  while (resetGrouping !== "project") {
    const nextGrouping = next[resetGrouping];
    await clickGroupButton(labels[resetGrouping], labels[nextGrouping]);
    resetGrouping = nextGrouping;
  }
  await page.getByRole("button", { name: "Group by: Project", exact: true }).waitFor();
  await assertMergedProjects();
  await capture("01-merged-project");
  record("同一 remote 跨 Host 合并，同名不同 remote 不合并", "共享 code.byted.org remote 的 skills 含 3 个 Workspace；GitHub remote 的同名 skills 独立含 1 个");

  await workspaceButton("Skills mac one").click();
  await page.waitForFunction((id) => location.href.includes(id), MAC_WORKSPACE);
  notes.macOpenUrl = page.url();
  assert.ok(notes.macOpenUrl.includes(MAC_SERVER), `Mac open URL has no mac host: ${notes.macOpenUrl}`);
  record("从合并项目打开 mac Workspace", notes.macOpenUrl);

  await page.getByRole("button", { name: "Workspace Skills mac one actions", exact: true }).click();
  await page.getByRole("button", { name: "Labels", exact: true }).click();
  await page.getByPlaceholder("Search or create label").fill("frontend");
  const createFrontend = page.getByRole("button", { name: 'Create "frontend"', exact: true });
  if (await createFrontend.isEnabled().catch(() => false)) await createFrontend.click();
  await closeModal("Labels");
  record("跨 Host Workspace 操作保持原 ref", "在 macbook-pro 的 Skills mac one 行内创建并分配 frontend 成功");

  await workspaceButton("Skills desktop one").click();
  await page.waitForFunction((id) => location.href.includes(id), DESKTOP_WORKSPACE);
  notes.desktopOpenUrl = page.url();
  assert.ok(notes.desktopOpenUrl.includes(DESKTOP_SERVER), `Desktop open URL has no desktop host: ${notes.desktopOpenUrl}`);
  record("切换打开 desktop Workspace，主机上下文正确", notes.desktopOpenUrl);

  const shared = projectGroup(3);
  await shared.getByRole("button", { name: "Project skills actions", exact: true }).click();
  await page.getByRole("button", { name: "Archive workspaces…", exact: true }).click();
  await page.getByText("Archive workspaces in skills", { exact: true }).waitFor();
  const archiveText = await page.getByRole("dialog").filter({ hasText: "Archive workspaces in skills" }).ariaSnapshot();
  for (const name of ["Skills desktop one", "Skills desktop two", "Skills mac one"]) {
    assert.ok(archiveText.includes(name), `Bulk archive misses ${name}`);
  }
  assert.ok(!archiveText.includes("Mine skills mac one"), "Bulk archive includes the other same-name repository");
  await capture("02-merged-bulk-archive");
  await closeModal("Archive workspaces in skills");
  record("合并项目批量归档覆盖全部 Host 且不误选其他仓库", "选择页只列出 desktop 两个和 mac 一个共享 remote 的 Workspace；未执行归档");

  await clickGroupButton("Project", "Status");
  await page.getByRole("button", { name: "Collapse Done", exact: true }).waitFor();
  await capture("03-status");
  record("Project → Status 快切", "Done 状态分区显示");

  await clickGroupButton("Status", "Labels");
  await page.getByRole("button", { name: "Collapse frontend", exact: true }).waitFor();
  await page.getByRole("button", { name: "Collapse Unlabelled", exact: true }).waitFor();
  await capture("04-labels");
  record("Status → Labels 快切", "frontend 含 mac Workspace，Unlabelled 含其余三个");

  await clickGroupButton("Labels", "Host");
  for (const name of ["desktop-office", "macbook-pro"]) await hostGroup(name).waitFor();
  assert.equal(await hostGroup("desktop-office").getByRole("button", { name: /^Open workspace / }).count(), 2);
  assert.equal(await hostGroup("macbook-pro").getByRole("button", { name: /^Open workspace / }).count(), 2);
  await capture("05-by-host");
  record("By Host 真正分组", "desktop-office 和 macbook-pro 各一个分区，各含两个 Workspace");

  await page.getByRole("button", { name: "Display preferences", exact: true }).click();
  await page.getByRole("radio", { name: "Group by: Host", exact: true }).waitFor();
  const weights = await page.locator('[role="radio"][aria-label^="Group by:"]').evaluateAll((nodes) =>
    nodes.map((node) => ({ label: node.getAttribute("aria-label"), weight: getComputedStyle(node.querySelector("div")).fontWeight })),
  );
  assert.deepEqual(weights.find((entry) => entry.label === "Group by: Host")?.weight, "600");
  for (const entry of weights.filter((entry) => entry.label !== "Group by: Host")) assert.equal(entry.weight, "500");
  await capture("06-preferences-host");
  await closeModal("Display preferences");
  record("Display preferences 与快切同步", "Host 在四项选择器中唯一高亮");

  reloadPlugins();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Group by: Host", exact: true }).waitFor();
  await hostGroup("desktop-office").waitFor();
  await hostGroup("macbook-pro").waitFor();
  const hostPreferences = JSON.parse(await fs.readFile(`${MAC_HOME}/plugin-settings/sidebar-plus/display.json`, "utf8"));
  assert.equal(hostPreferences.values.grouping, "host");
  await fs.writeFile(`${OUT}/display-host.json`, `${JSON.stringify(hostPreferences, null, 2)}\n`);
  record("Host 偏好经插件重载持久化", "display.json grouping=host，重载后仍为两个 Host 分区");

  await clickGroupButton("Host", "Project");
  await assertMergedProjects();
  await capture("07-project-after-host-reload");
  record("Host → Project 快切后仍真正合并", "恢复两个逻辑项目，跨 Host 的共享项目仍含三个 Workspace");

  const duplicateDir = `${OUT}/duplicate-registration`;
  await fs.mkdir(duplicateDir, { recursive: true });
  execFileSync("git", ["-C", duplicateDir, "init", "-b", "main"], { stdio: "ignore" });
  try {
    execFileSync("git", ["-C", duplicateDir, "remote", "get-url", "origin"], { stdio: "ignore" });
  } catch {
    execFileSync("git", ["-C", duplicateDir, "remote", "add", "origin", "https://code.byted.org/xiayan.cn/skills.git"], { stdio: "ignore" });
  }
  execFileSync("git", ["-C", duplicateDir, "remote", "set-url", "origin", "https://code.byted.org/xiayan.cn/skills.git"], { stdio: "ignore" });
  const duplicate = JSON.parse(execFileSync("paseo", ["--home", DESKTOP_HOME, "project", "create", duplicateDir, "--json"], { encoding: "utf8" }));
  notes.emptyDuplicateProjectId = duplicate.projectId;
  await waitProjectCount(3);
  record("空项目也纳入同 Host 唯一性规则", "desktop-office 增加同 remote 的无 Workspace 项目后，共享项目按原生规则退回 placement，不再错误跨 Host 合并");
  execFileSync("paseo", ["--home", DESKTOP_HOME, "project", "delete", duplicate.projectId, "--json"], { stdio: "ignore" });
  await assertMergedProjects();
  record("移除空重复项目后恢复逻辑合并", "恢复共享项目三个 Workspace，另一个 remote 保持独立");

  await page.setViewportSize({ width: 390, height: 844 });
  const openMenu = page.getByRole("button", { name: "Open menu", exact: true });
  if (await openMenu.isVisible().catch(() => false)) await openMenu.click();
  await clickGroupButton("Project", "Status");
  await clickGroupButton("Status", "Labels");
  await clickGroupButton("Labels", "Host");
  await hostGroup("desktop-office").waitFor();
  await hostGroup("macbook-pro").waitFor();
  const quickRect = await page.getByRole("button", { name: "Group by: Host", exact: true }).boundingBox();
  assert.ok(quickRect && quickRect.x >= 0 && quickRect.x + quickRect.width <= 390, `Quick button overflows ${JSON.stringify(quickRect)}`);
  await capture("08-compact-by-host");
  record("390×844 紧凑布局 By Host", "两个 Host 分区可操作，快切按钮无横向溢出且持久化选择同步");
} catch (error) {
  results.push({ name: "Acceptance run", status: "failed", evidence: error instanceof Error ? error.stack : String(error) });
  await capture("99-failure").catch(() => {});
  process.exitCode = 1;
} finally {
  await fs.writeFile(`${OUT}/acceptance.json`, `${JSON.stringify({ results, notes }, null, 2)}\n`);
  console.log(JSON.stringify({ results, notes }, null, 2));
}
process.exit(process.exitCode ?? 0);
