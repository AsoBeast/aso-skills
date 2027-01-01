# ASO skills for Claude Code, Cursor and Codex

aso-skills is a free, open-source pack of 13 [Agent Skills](https://agentskills.io) for App Store Optimization (ASO). Your AI coding assistant checks keyword rankings, researches keywords, audits a listing and reads reviews for iPhone and iPad apps. Seven skills need no API key and no account. Six more read the ranking history in an [AsoBeast](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills&utm_content=intro) workspace, hosted or self-hosted.

```bash
npx skills add AsoBeast/aso-skills
```

The installer asks which skills you want and which assistant you use. It supports Claude Code, Cursor, Codex, Gemini CLI, OpenCode and other assistants that read Agent Skills. To install one skill, add `--skill check-app-store-rankings`. The scripts need Node.js 22 or newer and have no dependencies.

Then ask your assistant, for example: "Where does my app rank for habit tracker in Germany?" The assistant picks the skill from your question.

[![An assistant answers "Where does Spotify rank for music player and podcasts?" with position 8 of 186 and position 3 of 187 in the US App Store on 24 December 2026. Install with npx skills add AsoBeast/aso-skills.](.github/assets/cover.png)](#example-check-app-store-keyword-rankings)

[![CI](https://github.com/AsoBeast/aso-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/AsoBeast/aso-skills/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Node.js 22 or newer](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](package.json)

In Claude Code you can install the same 13 skills as a plugin:

```bash
claude plugin marketplace add AsoBeast/aso-skills
claude plugin install aso-skills@asobeast
```

To update the plugin later, run `claude plugin update aso-skills@asobeast`.

## The 13 ASO skills and what to ask

### Seven skills that need no API key

| Skill                                                             | Ask, for example                                                           | Data                                           |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| [check-app-store-rankings](skills/check-app-store-rankings)       | "Where does my app rank for habit tracker in Germany?"                     | Apple's public Search API                      |
| [research-app-store-keywords](skills/research-app-store-keywords) | "Find keywords a new meditation app can still win."                        | Apple's public Search API                      |
| [audit-app-store-listing](skills/audit-app-store-listing)         | "Audit my App Store page and compare it with the top apps for my keyword." | Apple's public Lookup and Search API           |
| [analyze-app-store-reviews](skills/analyze-app-store-reviews)     | "What do people complain about since the last update?"                     | Apple's public review feed                     |
| [localize-app-store-listing](skills/localize-app-store-listing)   | "Which languages should I add to my listing next?"                         | Apple's public Lookup API and language table   |
| [write-app-store-metadata](skills/write-app-store-metadata)       | "Write a name, subtitle and keyword field for my app."                     | Your draft, checked offline                    |
| [plan-app-store-test](skills/plan-app-store-test)                 | "Do I have enough traffic to test new screenshots?"                        | Your App Analytics numbers, calculated offline |

### Six skills for an AsoBeast workspace

| Skill                                                                       | Ask, for example                                              | Can change, after your yes                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| [review-asobeast-week](skills/review-asobeast-week)                         | "What changed this week, and what do I do next?"              | Status of actions, and other changes you ask for |
| [explain-asobeast-rank-drop](skills/explain-asobeast-rank-drop)             | "Why did my rankings drop on Tuesday?"                        | Nothing                                          |
| [curate-asobeast-keywords](skills/curate-asobeast-keywords)                 | "Clean up my keywords and suggest better ones."               | Tracked keywords                                 |
| [plan-asobeast-listing-update](skills/plan-asobeast-listing-update)         | "Plan my next title, subtitle and keyword field."             | Notes on the charts                              |
| [compare-asobeast-competitors](skills/compare-asobeast-competitors)         | "Why does this competitor rank above me?"                     | Tracked competitors                              |
| [plan-asobeast-google-play-growth](skills/plan-asobeast-google-play-growth) | "Why do my Google Play installs fall, and what do I do next?" | Nothing                                          |

## Example: check App Store keyword rankings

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
- The subtitle and the keyword field are private. The assistant asks you for them.
- Reviews are a sample. Apple's review feed holds at most the newest 500 written reviews per country and often fails to answer. The skill says which pages are missing and leaves out the names of reviewers.
- A check shows one moment. Rankings move every day, so compare checks from several days before you draw a conclusion. [AsoBeast](#track-keyword-rankings-every-day-with-asobeast) runs the check every day and keeps the history.
- Apple limits requests to about 20 a minute, so a check of 30 keywords takes about 95 seconds.

## Check App Store rankings from the command line

Every script prints JSON, explains its options with `--help` and saves a long result to a file with `--output`. Clone the repository and run them from its root:

```bash
git clone https://github.com/AsoBeast/aso-skills
cd aso-skills
node skills/check-app-store-rankings/scripts/check-rankings.mjs --app 324684580 --keywords "music player,podcasts" --country us
node skills/research-app-store-keywords/scripts/research-keywords.mjs --keywords "habit tracker,routine planner" --country us
node skills/audit-app-store-listing/scripts/audit-listing.mjs --app 324684580 --keyword "music player"
node skills/analyze-app-store-reviews/scripts/read-reviews.mjs --app 324684580 --stars 1-2 --output reviews.json
```

Without a terminal, the [free ASO tools](https://asobeast.com/tools?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills&utm_content=tools) on asobeast.com check rankings, the keyword field and a listing in the browser.

## Track keyword rankings every day with AsoBeast

[AsoBeast](https://github.com/AsoBeast/asobeast) is an open-source ASO tool that checks your keywords every day and keeps the history. A workspace adds positions over time, Google Play apps, a popularity estimate and the listing changes of your competitors. The six skills read that history through the AsoBeast [MCP server](https://docs.asobeast.com/mcp/setup).

They work the same with the hosted version and with one you [host yourself](https://asobeast.com/self-host?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills&utm_content=self-host). Four of them can change data in the workspace. Each one names the change and waits for your yes. To rule changes out, connect a token without write access.

To use them, start a workspace. The hosted version is [free for 7 days](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills&utm_content=trial), then from $10 a month, and hosting it yourself is free. Then connect the [MCP server](https://docs.asobeast.com/mcp/setup) and ask "What changed this week, and what do I do next?"

## Questions

### Do I need an API key or a paid ASO tool?

No, not for seven of the thirteen skills. They use Apple's public Search API, Lookup API and review feed, or run offline. The six AsoBeast skills need an AsoBeast workspace.

### How do I install the skills in Cursor, Codex or Gemini CLI?

Run `npx skills add AsoBeast/aso-skills` and choose your assistant when the installer asks. The skills work in any assistant that reads Agent Skills, the open `SKILL.md` format, including Claude Code, Cursor, Codex, Gemini CLI and OpenCode.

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

The skills come from the makers of [AsoBeast](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills&utm_content=makers). They are MIT licensed and run on your machine. A star on GitHub helps other app developers find them.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and skill ideas are welcome in the [issues](https://github.com/AsoBeast/aso-skills/issues/new/choose). Report a security problem as [SECURITY.md](SECURITY.md) says. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). App Store, iPhone and iPad are trademarks of Apple Inc. This project is not affiliated with Apple. The other product names belong to their owners.
