# Session logging and backup

The server keeps a small, anonymous record of every game so you can see how it is
being played. Nothing here changes how the game behaves, and if logging is
unavailable the game simply carries on.

## What is recorded

- **Sessions:** lobby, start and end time, number of players, rounds played, how it
  ended (`completed`, `ended-by-host`, `returned-to-lobby`, `host-left`,
  `taken-over`, `idle-timeout`, `host-released`, `server-restart`), whether the
  priority timer ran out, and the rules version (`rulesVersion` in the backup
  files, `rules_version` in the database). Version 1 is the original game: two
  lives, MFA and Encryption each stopped one attack, and there were separate
  Secure Passwords and Passkeys cards. Version 2 is three lives and the revised
  cards: every card stops two attacks, Passkeys joined MFA, and Updates & Secure
  Coding and DDoS & Web Protection replaced Secure Passwords and Passkeys. The
  insights page judges each game by its own cards, measures each card only over
  players who could pick it, and labels retired cards "(old card)".
- **Players, numbered by final rank, never by name:** score, award, budget, breaches,
  the round they ran out of budget, priority order, defences picked, blocked or
  breached per round, seconds taken to complete the picks each round (paused time
  left out), whether priorities were set late, and how many times they
  disconnected. Ranking puts players still standing first, so in version 2 games
  the numbers are not simply score order.
- **Rounds:** the attack, how many players faced it and how many blocked it.
- **Events:** host claimed, away or back, lobby taken over or released, game paused
  or resumed, bad join codes, late joins refused, server start and stop.
- **Server health:** uptime, memory, connected sockets and active lobbies every 5
  minutes (kept for 30 days).
- **Exercise mode:** kept in the event log, not as a game session. When an
  exercise reaches the debrief or ends early, one event records the number of
  teams, the stage reached, the length, each numbered team's choices and its
  stage 1 result (plus its final tally if completed). The insights page counts
  exercises started, completed and ended early.

Player names are not stored anywhere. Per-player and per-round detail is deleted
after `DATA_RETENTION_DAYS` (default 365); the session totals are kept.

## Setup on Railway (one-off)

### 1. Attach a volume (keeps the log across redeploys)

In the Railway project: **+ New → Volume**, attach it to the app service and mount
it at `/data`. Railway then sets `RAILWAY_VOLUME_MOUNT_PATH` and the app stores
`dayzero.db` there. (Set `DATA_DIR` to override.)

### 2. Back up to a private repo (optional, recommended)

The backup goes to a **different, private** repo. It must not be this one: this repo
is public, and pushing to it would make Railway redeploy and end live games.

1. Create a private GitHub repo, for example `dayzero-data`, and add any file
   (a README) so the `main` branch exists.
2. Create a fine-grained personal access token: *Settings → Developer settings →
   Fine-grained tokens*. Repository access: only `dayzero-data`. Permission:
   **Contents: Read and write**.
3. In Railway, add two variables to the app service:
   - `BACKUP_REPO` = `your-username/dayzero-data`
   - `BACKUP_TOKEN` = the token

When a session ends it is copied to `sessions/YYYY-MM/<id>.json`, and the event log to
`events/YYYY-MM-DD.ndjson` (at most every 30 minutes). Failed uploads are retried
every 2 minutes. If the app starts with an empty volume it restores every session
from the repo.

Optional: `BACKUP_BRANCH` (default `main`), `BACKUP_INTERVAL_MS`.

## Reading the data

The database is SQLite: `dayzero.db` on the volume, or clone the data repo and read
the JSON files. Tables: `sessions`, `session_players`, `session_rounds`, `events`,
`health`.

## The hidden insights page

`/insights` shows the data as a dashboard: totals, attacks and defences, what players
put first, scores, how sessions ended, when games are played, a sessions table, events,
and server and backup health. It has a time-range picker and downloads (sessions as
CSV, everything as JSON).

It is switched off until you set a key:

1. In Railway, add a variable `ADMIN_KEY` with a long random value. One way to make
   one: run `openssl rand -base64 24` in a terminal.
2. Open `https://<your-app>/insights` and enter the key. Nothing on the page loads
   without it.

How it is protected:

- With no `ADMIN_KEY` set, `/insights` and `/api/insights` return "not found".
- The key is sent in a request header, never in the address, so it doesn't end up in
  browser history or server logs. It is kept only for the browser tab's session.
- Five wrong attempts from one address lock it out for a minute.
- The page is not linked from anywhere and tells search engines not to index it.
