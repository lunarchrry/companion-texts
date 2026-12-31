# Companion Texts

A [Lumiverse](https://github.com/prolix-oc/Lumiverse) extension that turns one of your character
cards into a companion who texts you — reminders about tasks, nudges to drink water, a morning
check-in, an evening recap, and the occasional text just because. Your character keeps their name
and voice, but in a companion role: in your corner, never guilt-tripping.

## Install

1. In Lumiverse: **drawer → Extensions → Add Extension → Install from Source**, paste this
   repository's URL, then **Install**.
2. Flip **Enable**, then open the **Texts** tab in the drawer → **Settings**. Lumiverse never
   switches an extension's permissions on by itself, so the top of Settings lists what is off —
   **Allow texting** (required), **Allow card access** (to pick one of your cards) and
   **Allow notifications** (optional, for texts while the app is in the background). Each one opens
   Lumiverse's own permission dialog, once. The same switches are under
   **Extensions → Companion Texts → Permissions → Enable All**.
3. Still in **Settings**: choose a character card or describe a custom companion, and say what
   they should call you. They text you first from there.

## What it does

- **Texts** — a messaging thread with your companion, as a drawer tab and an optional floating
  bubble. Say "just had a glass" or "I finished it" and they can log it for you.
- **Today** — trackers for water and tasks done (add your own: steps, reading, meds…) and a task
  list with due times and daily/weekly repeats.
- **Nudges** — task reminders at the due time, hours after it's missed and once in the evening;
  tracker reminders; morning check-in and evening recap; spontaneous texts; a reaction when you
  finish a task. Quiet hours (22:30–07:30) and a daily cap apply by default, and everything is
  adjustable in Settings.

Every text is a call to the model on your active connection profile. The scheduler runs inside
Lumiverse's backend once a minute, so texts go out while Lumiverse is running.
