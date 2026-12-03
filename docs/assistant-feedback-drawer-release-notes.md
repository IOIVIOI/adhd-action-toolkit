# Assistant Feedback and Global Drawer

## Interaction changes

- Capture actions now create a task directly instead of navigating to and
  pre-filling a second form.
- Capture actions expose visible running, success, error, undo, continue
  clarification, and open-tasks states.
- AI conversation records are kept across page navigation and browser reloads.
- Non-assistant pages show a compact 芽芽 dock in the lower-right corner.
- The dock shows a one-time, dismissible onboarding hint.
- Clicking the dock opens a global conversation drawer.
- Capture and clarification modes use a collapsed assistant bar so there is
  only one active input in the page.
- Navigation initiated by the assistant shows a transition notice before
  changing pages.

## Rollback

Pre-feature baseline:

```text
backup/pre-assistant-feedback
a3f8b0e feat: add adaptive assistant and task contract checks
```

To return to the exact pre-feature state:

```powershell
git switch backup/pre-assistant-feedback
```

Do not modify `main` or `v0.1.0-site-baseline`.
