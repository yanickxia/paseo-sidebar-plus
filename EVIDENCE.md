# Host aggregation UI acceptance evidence for finly/paseo-sidebar-plus#41

These artifacts cover the opt-in Host aggregation and Host row-field revision, ending with Project / Status-only grouping in `40788ee`. They live on this separate evidence branch so the implementation MR contains only product code and documentation. The earlier quick-switch-only captures remain in history but are no longer the current acceptance scope.

## Environment

- Packaged Paseo 0.20.2 Electron app on Linux, isolated `PASEO_HOME`, Electron `userData`, TCP ports, and Xvfb display
- Two daemons: `desktop-office` (local 0.20.2) and `macbook-pro` (connected 0.18.1), with the plugin reloaded on both before refreshing the renderer
- Real CDP-driven UI via Playwright, using the same connection path as Paseo's packaged desktop smoke harness
- Isolated Git projects created through the Paseo CLI; no production daemon or workspace is touched

## Fixtures and acceptance

| Case | Result |
| --- | --- |
| Shared `code.byted.org/xiayan.cn/skills` registration on desktop-office and macbook-pro | One `skills` heading with 3 workspaces: two from desktop-office and one from macbook-pro |
| Same-name `skills` with `github.com/yanickxia/skills` on macbook-pro | A separate `skills` heading, never merged with the shared remote |
| By Host | One desktop-office section and one macbook-pro section, each with 2 workspaces |
| Open workspaces from merged Project | URLs preserve the selected host and workspace (`/h/srv_…/workspace/wks_…` for both mac and desktop) |
| Workspace action | `frontend` label assigned successfully to the mac workspace through its own ref |
| Merged bulk archive selection | Exactly the shared 3 workspaces appear; the other same-name repository is excluded. No archive is executed |
| Quick switch | Project → Status → Labels → Host → Project updates actual sections |
| Persistence | Selected Host produces `display.json` with `grouping: "host"`; both plugins reload, and both Host sections remain |
| Preferences | Host is the only selected item in the four-option Group by control |
| Empty duplicate registration | A third desktop project with the shared remote but no workspace forces the native placement fallback. Its removal restores the merged view |
| Compact layout | 390×844 shows both Host sections and a toolbar without horizontal overflow |
| Offline legacy normalization | Two host-qualified aliases are removed through Move to group > Ungrouped while macbook-pro is offline. `membership` is `{}` offline and after reconnect; old aliases do not revive |
| New group in non-Project modes | New group is visible and usable in Status, Labels, and Host. Saving returns to Project and immediately reveals the group. Canceling from Status leaves Status unchanged and creates nothing |
| Aggregate hosts defaults Off | Missing legacy field is false. Default view has three host-local project headings; turning it on merges the shared 3 workspaces, and turning it off again restores them |
| All contributing hosts on Project headings | Merged heading shows desktop-office and macbook-pro, not an arbitrary single host. Show hosts only controls those labels, while By Host still forms host sections |
| Host workspace row field | New Host field has Line 2, Line 3, and Off placements. Saving and reload retain aggregateHosts=true and Host=line2. It is separate from project-level Show hosts |
| Project / Status only | The quick switch and preferences no longer offer Label or By Host. Legacy grouping values host and label fall back to Project. Optional aggregation and the optional row field remain active |

The pure test suite has 5 tests, including a consumer-path placement-shaped collision check for canonical persisted keys and settings translation.

`acceptance.json` contains all 14 assertion results and the actual open-workspace URLs. `offline-legacy-proof.txt` contains the additional offline/reconnect proof. `offline-legacy-regression.mjs` records that regression harness. `host-acceptance.mjs` records the repeatable UI harness. `display-host.json` is the persisted Host preference captured during acceptance.

## Screenshots

| File | Evidence |
| --- | --- |
| `host-merged-project.png` | Shared and other same-name logical projects; merged rows carry desktop-office and macbook-pro tags |
| `host-bulk-archive.png` | The merged project's selection page includes precisely its 3 workspaces and not the other same-name project |
| `host-by-host.png` | True By Host sections |
| `host-preferences.png` | Host selected among Project, Status, Labels, and Host |
| `host-compact-by-host.png` | Compact Host sections without toolbar overflow |
| `legacy-membership.png` | Legacy membership under the two host-qualified aliases before going offline |
| `offline-ungroup-persists.png` | The offline Ungrouped result remains after reconnecting macbook-pro |
| `bug-status-new-group-visible.png` | New group remains visible in Status instead of disappearing |
| `bug-host-group-created.png` | The Host group created from Host immediately appears in Project |
| `toggle-off-default.png` | Aggregate hosts Off keeps host-local Project titles |
| `toggle-on-all-host-tags.png` | Aggregate hosts On shows both host badges on a merged Project while keeping its name visible |
| `host-field-line2.png` | Independent Host row field displays the correct source host on Line 2 |
| `two-group-modes.png` | Group by is limited to Project and Status |

`aggregate-toggle-acceptance.json` records the 8 opt-in assertions, `aggregate-toggle-acceptance.mjs` records its repeatable harness, and `display-aggregate-on.json` captures the persisted aggregateHosts=true and Host=line2 settings. `two-modes-acceptance.json` and `two-modes-acceptance.mjs` record the three Project / Status-only checks, including the two legacy fallback cases.

`new-group-acceptance.json` records all four New group regression assertions, and `new-group-regression.mjs` is the repeatable harness.

The harness closes all isolated applications, daemons, and displays after evidence collection.
