# ASO skills

App Store Optimization skills for AI coding assistants. They read live App Store data, so your assistant works from evidence instead of guesses. Seven need no API key and no account. Five more work with the history in your AsoBeast workspace.

```bash
npx skills add AsoBeast/aso-skills
```

The installer asks which skills you want and supports any assistant that reads [Agent Skills](https://agentskills.io). The scripts need Node.js 22 or newer and have no dependencies.

## Skills

### With public App Store data

| Skill                                                             | Ask for example                                                  | Data                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| [check-app-store-rankings](skills/check-app-store-rankings)       | "Where does my app rank for habit tracker in Germany?"           | Apple's public Search API                      |
| [research-app-store-keywords](skills/research-app-store-keywords) | "Find keywords a new meditation app can still win."              | Apple's public Search API                      |
| [audit-app-store-listing](skills/audit-app-store-listing)         | "Audit my App Store page and compare it with the apps above me." | Apple's public Lookup and Search API           |
| [analyze-app-store-reviews](skills/analyze-app-store-reviews)     | "What do people complain about since the last update?"           | Apple's public review feed                     |
| [localize-app-store-listing](skills/localize-app-store-listing)   | "Which languages should I add to my listing next?"               | Apple's public Lookup API and language table   |
| [write-app-store-metadata](skills/write-app-store-metadata)       | "Write a name, subtitle and keyword field for my app."           | Your draft, checked offline                    |
| [plan-app-store-test](skills/plan-app-store-test)                 | "Do I have enough traffic to test new screenshots?"              | Your App Analytics numbers, calculated offline |

### With your AsoBeast workspace

| Skill                                                               | Ask for example                                   | Can change, after your yes |
| ------------------------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| [review-asobeast-week](skills/review-asobeast-week)                 | "What changed this week, and what do I do next?"  | Status of actions          |
| [explain-asobeast-rank-drop](skills/explain-asobeast-rank-drop)     | "Why did my rankings drop on Tuesday?"            | Nothing                    |
| [curate-asobeast-keywords](skills/curate-asobeast-keywords)         | "Clean up my keywords and suggest better ones."   | Tracked keywords           |
| [plan-asobeast-listing-update](skills/plan-asobeast-listing-update) | "Plan my next title, subtitle and keyword field." | Notes on the charts        |
| [compare-asobeast-competitors](skills/compare-asobeast-competitors) | "Why does this competitor rank above me?"         | Tracked competitors        |

These need an [AsoBeast](https://asobeast.com/?utm_source=aso-skills&utm_medium=readme&utm_campaign=skills) workspace, hosted or self-hosted, connected over [MCP](https://docs.asobeast.com/mcp/setup).

## What the public data can and cannot tell you

This is about the first seven skills. An AsoBeast workspace also holds Google Play apps, daily history and a popularity estimate, and those skills say how to read them.

- **Positions are close to the App Store, not identical.** Apple's Search API approximates the order people see on a phone. It returns up to 200 apps per keyword. Positions far down the list are rough, because Apple can answer the same search in two slightly different orders.
- **There is no search volume.** Apple does not publish it here, so no skill reports or estimates it.
- **The subtitle and keyword field are not public.** The assistant asks you for them.
- **Reviews are a sample.** Apple's feed holds the newest 500 written reviews per country at most and often fails to answer. The skill says which pages are missing. It drops the names of reviewers.
- **One check is one moment.** Rankings move every day, so compare checks from several days before you draw a conclusion.
- **App Store only.** The first seven skills do not cover Google Play or Mac apps.
- **Apple limits requests** to about 20 a minute, so a check of 30 keywords takes about 95 seconds.

## Use the scripts without an assistant

```bash
node skills/check-app-store-rankings/scripts/check-rankings.mjs --app 324684580 --keywords "music player,podcasts" --country us
```

Every script prints JSON and explains its options with `--help`.

## Who makes this

The skills come from the makers of [AsoBeast](https://github.com/AsoBeast/asobeast), an open-source ASO tool that checks your keywords every day and keeps the history. The skills are free and run on your machine. The first seven send requests only to Apple, and the AsoBeast skills talk only to the instance you connect. Your assistant reads what they return, including review texts. To let them read but never change anything, connect a token without write access.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and ideas are welcome in the issues.

## License

[MIT](LICENSE). App Store and iPhone are trademarks of Apple Inc. This project is not affiliated with Apple.
