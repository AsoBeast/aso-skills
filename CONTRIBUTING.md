# Contributing

```bash
npm install
npm test
npm run check
```

## Layout

- `skills/<name>/SKILL.md` tells the assistant when and how to use the skill.
- `skills/<name>/scripts/` holds the script and the logic only that skill needs.
- `src/` holds the modules several skills share.
- `skills/<name>/scripts/lib/` holds copies of those modules, because the installer copies each skill on its own.

Edit `src/`, never `lib/`, then run `npm run sync`. `npm run check` fails when a copy is out of date.

## AsoBeast skills

Skills with `asobeast` in their name call the AsoBeast MCP server. Write a call as `tool(parameter, other: "value")`. `npm test` checks each one against `tests/fixtures/asobeast-tools.json`, a copy of the [published tool list](https://docs.asobeast.com/mcp/tools). A weekly job fails when that list changes. Then run `npm run sync:asobeast` and `npm test`.

## Rules

- No comments in code. Names and small functions explain it.
- No runtime dependencies.
- Write the failing test first. Tests never call Apple.
- A skill claims only what its data shows. No search volume, no promised rankings.
- Conventional commits and branches, such as `feat: add a review skill` on `feat/review-skill`.
