# Agent rules

Hard rules for every change in this repository:

- Never modify, delete, or reformat anything under `original/`. That tree is a frozen reference.
- Analytics-only scope. Do not port the Twig game.
- Prefer reading behavior from `original/analytics/index.html` over inventing features.
- Stack: Vite + React + TypeScript. The host shell is `src/host`. Each analytics app is `src/<app-id>` (today `src/linear-analytics`). Vite, TypeScript, and npm scripts live at the repository root.
