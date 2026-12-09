# UI acceptance evidence for finly/paseo-sidebar-plus#41

These artifacts support PR #41 at implementation commit `23a566687b4cf9be600eae1040e52d7ff0565c26`. They are kept on this separate evidence branch so the implementation PR contains only product code and documentation.

## Environment

- Packaged Paseo 0.20.2 Electron app on Linux
- Isolated `PASEO_HOME`, Electron `userData`, TCP ports, and Xvfb display
- CDP-driven UI interactions against the real app
- Two projects (`alpha`, `beta`), three workspaces, and a `frontend` label assigned to Alpha one

## Captures

| File | Evidence |
| --- | --- |
| `01-project.png` | Initial Project grouping and quick Group by button |
| `02-status.png` | Status grouping after the first press |
| `04-labels.png` | Labels grouping with frontend and Unlabelled sections |
| `05-project-after-reload.png` | Project grouping restored after the Labels state survived a plugin reload and another button press |
| `07-compact-preferences-status.png` | 390×844 compact layout with Status selected in Display preferences |
| `09-compact-labels-dark.png` | Compact dark theme after switching from Status to Labels |

`acceptance.json` records the complete acceptance checklist, including persistence and static checks.
