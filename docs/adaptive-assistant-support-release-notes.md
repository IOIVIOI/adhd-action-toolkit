# Adaptive Assistant and Emotional Support

## Scope

- Added a direct natural-language assistant entry with text and up to 60 seconds
  of continuous voice input.
- Added safe routing to capture, task clarification, tasks, schedule, rescue, or
  an in-place answer.
- Added task-contract checks for deliverable, completion criteria, constraints,
  and dependencies.
- Added confirmed / inferred / unknown labels so incomplete information is not
  presented as fact.
- Required explicit skeleton confirmation before task-part refinement.
- Added short, context-aware emotional support messages that return to a
  concrete next action.
- Added animated assistant states for idle, listening, thinking, ready, success,
  and error, with reduced-motion support.

## Data compatibility

- Existing tasks and task trees remain valid.
- New metadata fields are optional:
  - `ai_meta.contract_items`
  - `ai_meta.skeleton_confirmed`
  - `ai_meta.support_message`
- Old tasks with action nodes are treated as confirmed. Skeleton-only old tasks
  are treated as unconfirmed.

## Rollback

Development baseline before this feature:

```text
backup/pre-adaptive-assistant
a6b4ef2 feat: introduce assistant-first navigation
```

To return to the exact pre-feature state:

```powershell
git switch backup/pre-adaptive-assistant
```

Do not modify `main` or `v0.1.0-site-baseline`.
