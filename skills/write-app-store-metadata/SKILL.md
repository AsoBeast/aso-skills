---
name: write-app-store-metadata
description: Use when someone writes, shortens or checks an App Store app name, subtitle or keyword field, asks what to put in the 100 character keyword field, wants a listing draft that covers target keywords, or writes promotional text, release notes, screenshot captions or an in-app event. Not for Google Play.
license: MIT
compatibility: Needs Node.js 22 or newer.
---

# Write App Store metadata

Drafts the three fields App Store search reads and checks them against Apple's guidance. The script runs offline and needs Node.js 22 or newer.

## Steps

1. Collect the brand name, the current name, subtitle, keyword field, categories and developer name, the target phrases in order of importance and the language. Ask for the subtitle and keyword field, because Apple does not publish them.
2. Draft the fields:
   - **Name, 30 characters:** the brand and the most important phrase, readable as a name.
   - **Subtitle, 30 characters:** the next phrase, written as a benefit for people.
   - **Keyword field, 100 characters:** single words that are not in the name, subtitle, category or developer name, separated by commas without spaces.
3. From this skill's folder, check the draft:

```bash
node scripts/check-metadata.mjs --name "Habit Garden: Daily Tracker" --subtitle "Build routines that stick" --keywords "streak,planner,mood" --categories "Productivity" --developer "Garden Labs" --targets "habit tracker,routine planner" --locale en-US
```

4. Fix every issue and run it again until `issues` is empty or you can explain what is left. Spend free keyword characters on words from `missingWords`. In Chinese, Japanese or Korean, a single character there is often a piece of a longer word, so add the whole word.
5. Offer two or three versions of the name and subtitle, and say which phrases each one covers. Check every version with the script before you show it.
6. When important phrases do not fit, mention that Apple lets a custom product page appear in search for keywords assigned to it.

## Read the result

- Each entry in `issues` names the `field`, the `rule`, a `message` and the `words` it is about.
- `cleanedKeywords` is the field without the wasted words. Generic words inside a phrase are flagged but kept, because "new" matters in "new york" and "app" does not in "habit app". Decide each one.
- A `tooShort` keyword such as `ai` or `tv` is flagged and kept. Apple's help asks for keywords longer than two characters, so say that and let the person decide.
- `targets[].isCovered` means that every word of the phrase appears in the draft, except the generic words listed in `ignoredWords`. It does not mean that the app will rank for it.
- `overBytes` appears because Apple's own pages disagree. Its search guide says 100 characters and App Store Connect Help says 100 bytes. Ask the person to confirm in App Store Connect.
- `languageRules: "skipped"` means that filler and plural rules were not applied, because they fit English only. Check filler words and plurals by hand in that language.

## When the script fails

It prints `{"error": {"code", "message"}}` and exits with 2 when an option is wrong or missing. Pass the message on.

## Other texts

Promotional text, the description, What's New and in-app events have limits too. Check them with:

```bash
node scripts/check-texts.mjs --promotional-text "Plan your new year in five minutes" --event-name "New Year Streak" --event-short "Keep one habit for 30 days" --event-long "Pick a habit, check in every day and earn the January badge."
```

- **Promotional text, 170 characters:** what is new or timely now. It can change without a new version.
- **What's New, 4000 characters:** the change people will notice first, then the rest. "Bug fixes" alone tells them nothing.
- **In-app event:** the name in title case is the name of the event, not a call to action. The short description is for the card and the long one for the details page. Apple rejects events that name a price. The script finds common ways to write one, so read the text yourself too. When people must pay to take part, tell the person to mark in App Store Connect that a purchase is required.

## Screenshot captions

Write one benefit per screenshot, in a few words that can be read at thumbnail size. The first three appear in search results, so they carry the message. Apple does not say that it reads captions for search, so do not promise that keywords in them help rankings.

## Rules for the draft

- Use only facts the person confirmed. No invented awards, user numbers, features or fixes.
- No competitor names or trademarks in any field, because Apple can reject the app for them.
- A name that reads as a list of keywords fails, even when it fits the limit.
- Each language is its own draft. Research its phrases instead of translating the English ones.

The person publishes the change in App Store Connect, together with a new app version.
