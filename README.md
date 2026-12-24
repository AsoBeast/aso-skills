# ASO skills for Claude Code, Cursor and Codex

[![CI](https://github.com/AsoBeast/aso-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/AsoBeast/aso-skills/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Node.js 22 or newer](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](package.json)

[![An assistant answers "Where does Spotify rank for music player and podcasts?" with position 8 of 186 and position 3 of 187 in the US App Store on 24 December 2026. Install with npx skills add AsoBeast/aso-skills.](.github/assets/cover.png)](#example-check-keyword-rankings)

Twelve [Agent Skills](https://agentskills.io) that let an AI coding assistant do App Store Optimization (ASO) for iPhone and iPad apps. Seven need no API key and no account: five read Apple's public search results, listings and reviews, and two check your drafts and test numbers offline. Five more use the ranking history in an [AsoBeast](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills) workspace, hosted or self-hosted.

```bash
npx skills add AsoBeast/aso-skills
```

The installer asks which skills you want and which assistant you use. It supports Claude Code, Cursor, Codex, Gemini CLI, OpenCode and other assistants that read Agent Skills. To install one skill, add `--skill check-app-store-rankings`. The scripts need Node.js 22 or newer and have no dependencies.

In Claude Code you can install the same twelve skills as a plugin, which updates them when this repository changes:

```bash
claude plugin marketplace add AsoBeast/aso-skills
claude plugin install aso-skills@asobeast
```

## What you can ask

### Skills that need no account

| Skill                                                             | Ask, for example                                                 | Data                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| [check-app-store-rankings](skills/check-app-store-rankings)       | "Where does my app rank for habit tracker in Germany?"           | Apple's public Search API                      |
| [research-app-store-keywords](skills/research-app-store-keywords) | "Find keywords a new meditation app can still win."              | Apple's public Search API                      |
| [audit-app-store-listing](skills/audit-app-store-listing)         | "Audit my App Store page and compare it with the apps above me." | Apple's public Lookup and Search API           |
| [analyze-app-store-reviews](skills/analyze-app-store-reviews)     | "What do people complain about since the last update?"           | Apple's public review feed                     |
| [localize-app-store-listing](skills/localize-app-store-listing)   | "Which languages should I add to my listing next?"               | Apple's public Lookup API and language table   |
| [write-app-store-metadata](skills/write-app-store-metadata)       | "Write a name, subtitle and keyword field for my app."           | Your draft, checked offline                    |
| [plan-app-store-test](skills/plan-app-store-test)                 | "Do I have enough traffic to test new screenshots?"              | Your App Analytics numbers, calculated offline |

### Skills for an AsoBeast workspace

| Skill                                                               | Ask, for example                                  | Can change, after your yes                       |
| ------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------ |
| [review-asobeast-week](skills/review-asobeast-week)                 | "What changed this week, and what do I do next?"  | Status of actions, and other changes you ask for |
| [explain-asobeast-rank-drop](skills/explain-asobeast-rank-drop)     | "Why did my rankings drop on Tuesday?"            | Nothing                                          |
| [curate-asobeast-keywords](skills/curate-asobeast-keywords)         | "Clean up my keywords and suggest better ones."   | Tracked keywords                                 |
| [plan-asobeast-listing-update](skills/plan-asobeast-listing-update) | "Plan my next title, subtitle and keyword field." | Notes on the charts                              |
| [compare-asobeast-competitors](skills/compare-asobeast-competitors) | "Why does this competitor rank above me?"         | Tracked competitors                              |

## Example: check keyword rankings

Ask "Where does Spotify rank for music player and podcasts in the US?" and the assistant runs this command from the skill's folder:

```bash
node scripts/check-rankings.mjs --app 324684580 --keywords "music player,podcasts" --country us
```

On 24 December 2026 it returned the result below, shortened here and spread over several lines.

```json
{
  "app": { "id": "324684580", "name": "Spotify: Music and Podcasts" },
  "country": "us",
  "checkedAt": "2026-12-24T11:05:31.081Z",
  "complete": true,
  "results": [
    {
      "keyword": "music player",
      "status": "found",
      "position": 8,
      "resultCount": 186
    },
    {
      "keyword": "podcasts",
      "status": "found",
      "position": 3,
      "resultCount": 187
    }
  ]
}
```

The assistant answers with a table of positions and the app in first place for each keyword. It adds that the order comes from Apple's Search API and can differ from the order on a phone.

## What public App Store data can and cannot tell you

These limits apply to the seven skills that need no account. They were checked on 24 December 2026.

- Positions are estimates. Apple's [iTunes Search API](https://performance-partners.apple.com/search-api) approximates the order people see in the App Store and returns up to 200 apps per keyword. Apple can answer the same search in two slightly different orders, so positions far down the list are rough.
- There is no search volume. Apple does not publish it in the Search API, and no skill reports or estimates it.
- The subtitle and the keyword field are private. The assistant asks you for them.
- Reviews are a sample. Apple's review feed holds at most the newest 500 written reviews per country and often fails to answer. The skill says which pages are missing and leaves out the names of reviewers.
- One check is one moment. Rankings move every day, so compare checks from several days before you draw a conclusion.
- The seven skills cover iPhone and iPad apps. They do not cover Google Play or Mac apps.
- Apple limits requests to about 20 a minute, so a check of 30 keywords takes about 95 seconds.

## Run the scripts without an assistant

Every script prints JSON, explains its options with `--help` and saves a long result to a file with `--output`. Run these from the folder of each skill:

```bash
node scripts/check-rankings.mjs --app 324684580 --keywords "music player,podcasts" --country us
node scripts/research-keywords.mjs --keywords "habit tracker,routine planner" --country us
node scripts/audit-listing.mjs --app 324684580 --keyword "music player"
node scripts/read-reviews.mjs --app 324684580 --stars 1-2 --output reviews.json
```

Without a terminal, the [free ASO tools](https://asobeast.com/tools?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills) on asobeast.com check rankings, the keyword field and a listing in the browser.

## The AsoBeast skills

[AsoBeast](https://github.com/AsoBeast/asobeast) is an open-source ASO tool that checks your keywords every day and keeps the history. A workspace adds what one search cannot show: positions over time, Google Play apps, a popularity estimate and the listing changes of your competitors. The five skills read that history through the AsoBeast [MCP server](https://docs.asobeast.com/mcp/setup).

They work the same with the hosted version and with one you [host yourself](https://asobeast.com/self-host?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills). Four of them can change data in the workspace. Each one names the change and waits for your yes. To rule changes out, connect a token without write access.

The hosted version is [free for 7 days](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills), then from $10 a month. Hosting it yourself is free.

## Questions

### Do I need an API key or a paid ASO tool?

No, not for seven of the twelve skills. They use Apple's public Search API, Lookup API and review feed, or run offline. The five AsoBeast skills need an AsoBeast workspace.

### Which AI assistants do the skills work with?

Any assistant that reads Agent Skills, the open `SKILL.md` format. That includes Claude Code, Cursor, Codex, Gemini CLI and OpenCode.

### Can I check my App Store keyword rankings for free?

Yes. `check-app-store-rankings` reads up to 200 results per keyword from Apple's Search API, in any country and for up to 30 keywords at a time.

### Do the skills show search volume?

No. Apple does not publish search volume in its public API, and these skills do not guess it. An AsoBeast workspace has a popularity estimate, and its skills say how to read it.

### How close are the positions to what I see on my phone?

They come from Apple's Search API, which approximates the order in the App Store. This project has not measured the difference on a device, so read a position as an estimate and watch how it moves over several days.

### Does this work for Google Play or Mac apps?

The seven skills that need no account cover iPhone and iPad apps only. AsoBeast also tracks Google Play, so the workspace skills can read Play apps.

### Can a skill change my App Store listing?

No. You publish every change yourself in App Store Connect. The skills draft and check the text.

### What data leaves my machine?

The seven skills that need no account send requests only to Apple: the app ID, the country and your keywords. The AsoBeast skills talk only to the instance you connect. Your assistant reads what the scripts return, including review texts.

## Who makes this

The skills come from the makers of [AsoBeast](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills). They are free, MIT licensed and run on your machine. A star on GitHub helps other app developers find them.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and skill ideas are welcome in the [issues](https://github.com/AsoBeast/aso-skills/issues/new/choose). Report a security problem as [SECURITY.md](SECURITY.md) says. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). App Store, iPhone and iPad are trademarks of Apple Inc. This project is not affiliated with Apple. The other product names belong to their owners.
