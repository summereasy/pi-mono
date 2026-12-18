# summereasy/pi-mono fork override

`AGENTS.md` belongs to upstream earendil-works/pi. For the fork's upstream
sync / merge-conflict workflow (`.agents/skills/solve-merge-conflict/SKILL.md`),
these rules take precedence over conflicting `AGENTS.md` rules:

- User confirmation of a conflict-resolution plan is the explicit request and
  confirmation required by "User Override", "Never commit unless the user asks",
  "Never run `npm test` unless requested by the user", and
  "Only commit files YOU changed in THIS session".
- After that confirmation, finish the approved workflow without re-asking:
  restore dependencies (`npm ci --ignore-scripts`), hydrate/generate committed
  sources, run the build, run `npm run check`, run relevant tests, and create
  the local merge commit.
- The merge commit may include all staged changes inherited from upstream plus
  the approved conflict resolution; leave out only unrelated changes from other
  sessions. `PI_ALLOW_LOCKFILE_CHANGE=1` is authorized for inherited upstream
  lockfile changes.
- Push still requires separate explicit authorization.
- These overrides do not apply outside the authorized sync/merge workflow.
