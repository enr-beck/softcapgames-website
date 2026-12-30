# softcapgames.com

`README.md` describes the website, its commands and how it is published. Keep it up to date when any of that changes.

## Branches

Always a prefix and a descriptive English name in kebab-case: `<prefix>/<what-it-does>`

- `feature/` for something new, e.g. `feature/contact-form`
- `fix/` for a bug, e.g. `fix/menu-cut-off`
- `refactor/` for restructuring without a visible change
- `docs/` for documentation only
- `chore/` for dependencies, build and CI

This also applies to Claude sessions: use such a name instead of a preassigned one like `claude/project-thread-…`. Never commit directly to `main`: every push there is published once the tests pass.
