## What changed

<!-- One paragraph: the task id from TASK.md and what it delivers. -->

Task: `TASK-x.y`

## Evidence (required — no evidence, no merge)

Paste the real command output, not a summary.

```
$ bun run verify
<output>
```

```
$ bun run ui:gate        # UI tasks only
<output>
```

## Acceptance criteria

<!-- Copy the AC lines from TASK.md and tick only what the evidence proves. -->

- [ ] AC 1
- [ ] AC 2

## Risk / follow-ups

<!-- Anything deferred, any assumption made without confirmed docs. -->

- [ ] None

## Checklist

- [ ] Feature branch, not `main`
- [ ] `CLAUDE.md` + `.claude/rules/*` followed
- [ ] No secrets or `.env.local` committed
- [ ] Docs/contracts (BRD, PLAN, TASK) updated if behaviour changed
