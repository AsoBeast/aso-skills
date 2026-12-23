---
name: write-app-store-metadata
description: Use when someone writes, shortens or checks an App Store app name, subtitle or keyword field, asks what to put in the 100 character keyword field, or wants a listing draft that covers target keywords. Not for Google Play or the long description.
---

# Write App Store metadata

Drafts the three fields App Store search reads and checks them against Apple's guidance. The script runs offline and needs Node.js 22 or newer.

## Steps

1. Collect the current name, subtitle, keyword field and categories, the target phrases in order of importance and the language. Ask for the subtitle and keyword field, because Apple does not publish them.
2. Draft the fields:
   - **Name, 30 characters:** the brand and the most important phrase, readable as a name.
   - **Subtitle, 30 characters:** the next phrase, written as a benefit for people.
   - **Keyword field, 100 characters:** single words that are not in the name, subtitle or category, separated by commas without spaces.
3. From this skill's folder, check the draft:

```bash
node scripts/check-metadata.mjs --name "Habit Garden: Daily Tracker" --subtitle "Build routines that stick" --keywords "streak,planner,mood" --categories "Productivity" --targets "habit tracker,routine planner" --locale en-US
```

4. Fix every issue and run it again until `issues` is empty or you can explain what is left. Spend free keyword characters on words from `missingWords`.
5. Offer two or three versions of the name and subtitle, and say which phrases each one covers.

## Read the result

- `cleanedKeywords` is the field without the flagged words. It is a suggestion: keep a flagged word that belongs to a proper name, such as "new" in "new york".
- `targets[].isCovered` means that every word of the phrase appears in the draft. It does not mean that the app will rank for it.
- `overBytes` appears because Apple's own pages disagree. Its search guide says 100 characters and App Store Connect Help says 100 bytes. Ask the person to confirm in App Store Connect.
- `languageRules: "skipped"` means that filler and plural rules were not applied, because they fit English only.

## Rules for the draft

- Use only facts the person confirmed. No invented awards, user numbers or features.
- No competitor names or trademarks in any field, because Apple can reject the app for them.
- A name that reads as a list of keywords fails, even when it fits the limit.
- Each language is its own draft. Research its phrases instead of translating the English ones.

The person publishes the change in App Store Connect, together with a new app version.
