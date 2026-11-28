# Day Zero Live — Facilitator Guide

> **Cyber defence multiplayer game**
> A big screen for the room, phones for the players.
> This guide includes the answer key: don't show it on the big screen during a game.

The web version (`/facilitator.html`) builds its tables from the game's own data.
If you change rules in `public/shared.js`, update the tables below to match.

---

## 0. Two lobbies (A and B)

The home page shows **Lobby A** and **Lobby B**, each with a live status: 🟢 Free, 🟡 Open (waiting for players) or 🔴 In use (game running). Two facilitators can run separate games at the same time on the same site.

- Pick a **Free** lobby to host it. A busy lobby is locked so you can't interrupt a running game.
- If your laptop drops off or you refresh, you have **5 minutes** to come back and keep the game going (same browser tab). After that the lobby is freed.
- **⋯ → Leave this lobby** ends the session and frees the lobby.
- "Take over" only appears once a lobby's host has been disconnected for 30 seconds (`TAKEOVER_AFTER_MS`). A lobby whose host is connected cannot be taken over, and a player's phone can never host.
- New players can join **until the first attack** (in the lobby, during priorities and while Round 1 is being picked). After that only existing players can reconnect.
- There is no facilitator PIN: whoever opens a free lobby's dashboard becomes its host. Player phones still cannot start, pause, reset or flush a game. Don't share the dashboard link with players. On phones, the home page puts joining first and checks before opening a dashboard.
- `LOBBIES=A,B,C` adds more lobbies; `HOST_GRACE_MS` changes the 5-minute window.

### Exercise mode

The purple **Exercise** lobby runs a three-stage tabletop exercise, **The Job Application**, for discussion rather than scores: a partner is phished, then you are, then your data has gone. Teams use their own phone page (one phone per table works well).

- The full script, with every answer and rule, is at **`/exercise-guide`** (don't show it on the big screen during a session).
- Hosting, taking over, join codes and removing a team work as in the game lobbies. Teams can join until the stage 1 results.
- The stage timer (4 minutes; −30s, +30s and pause on screen) is only a guide: nothing locks until you press **Reveal results**. Teams can change their choices until then.
- The content lives in `exercise/scenario.js`. `EXERCISE_TIMER` sets the timer in seconds; `EXERCISE_LOBBY=off` hides the exercise lobby.

---

## 1. Setup

1. On the big screen, open the home page and choose a free lobby.
2. Click once, or press a key, so the browser will play sound.
3. The lobby shows a large QR code and a 3-digit code. Players scan it, or go to the site and enter the code. Names appear beside it.
4. Press **Start game**. Latecomers can still join until the first attack.

> Everyone starts with a **£300,000 ICO budget**: three lives. Each breach is a **£100,000 fine**.

---

## 2. Game flow

1. **Priorities (2 minutes).** Players rank 💰 Money, 💾 Data and ⚙️ Maintain Services. The screen shows who is ready, never what they chose. **Show priority split** reveals the share who put each first. Press **Start Round 1**, or let the timer run out (`PRIORITY_TIMER` sets the default, in seconds). You are warned if some are still choosing; they can still choose after Round 1 starts.
2. **Pick (2 minutes).** Players pick defences and press **Lock in**. They can change picks until then. When everyone has locked in, the attack starts after 5 seconds (`AUTO_END_MS`).
3. **Attack.** A full-screen scan rolls round all nine attacks, slows down and locks on as the drum hits. No screen shows any result until it finishes.
4. **Reveal.** The big screen shows how many blocked it and what stops it. Each phone shows its own result. **View players** shows ✓ or ✕ for each person.
5. After Round 3, press **Show results** for places, awards and a round-by-round debrief. **Back to lobby** keeps everyone joined.

---

## 3. Running the room

| Key or button | What it does |
|---------------|--------------|
| `→` `Space` `Page Down` (presentation clicker) | The main button: start the game, start Round 1, end a round (asks first if anyone hasn't locked in), start the next round, show results. It never leaves the final results. |
| `←` `Page Up` | Switch between the attack and the players' results. In a confirmation box, back cancels and next confirms. |
| `P` or **Pause** | Stops the clock and freezes picks. Paused time never counts against speed. |
| **−30s / +30s** | Changes the time left. |
| `M` or 🔊 | Mute (remembered on that computer). |
| `F` | Full screen. |
| **⋯** menu | Show the QR code, open this guide (lobby and results only), back to the lobby keeping players, leave the lobby, end the session. |
| Click a name twice (or its ✕ twice) | Removes that player. The first click covers the name with "Click again to remove", so it leaves the screen at once; it cancels itself after 4 seconds. Works in the lobby and during rounds, not on the final results. Their phone says they were removed. They can rejoin only before the first attack. |

**Phones** stay awake while playing. If a phone loses signal it shows "Reconnecting…" and rejoins by itself. A dropped phone is waited for 30 seconds (`AWAY_GRACE_MS`), then stops holding up the round.

---

## 4. Rounds

| Stage | What happens | Player action | Rules |
|-------|--------------|---------------|-------|
| **Priorities** | Rank Money, Data, Maintain Services. The phone lists each one's attacks. | Tap in order, **Save priorities** | 75% of score. Final once saved. |
| **Round 1** | Choose **2 defences** | Pick, then **Lock in** | Defences stay in place. |
| **Round 2** | Choose **2 more** (4 in place) | Pick, then **Lock in** | As above. |
| **Round 3** | Choose **1 more** (5 in place) | Pick, then **Lock in** | Final round. |
| **Attack** | One attack from each priority group, in a random order | Watch the big screen | No attack repeats in a game. |
| **Result** | Blocked if any defence in place stops the attack | See the result and what stops it | Blocked: no cost. Breached: −£100,000. |

---

## 5. Answer key

| Defence | Protects | 🎣 Phish | 🦠 Mal | 🔒 Ransom | 🌊 DDoS | 💉 SQL | ⚡ 0-Day | 🏢 Insider | 📤 Exfil | 🎭 Social |
|---------|----------|---|---|---|---|---|---|---|---|---|
| 🛡️ Firewall | ⚙️ | — | ✅ | — | ✅ | — | — | — | — | — |
| 💻 Endpoint Protection | 💰 ⚙️ | — | ✅ | ✅ | — | — | — | — | — | — |
| 🔐 MFA & Passkeys | 💰 💾 | ✅ | — | — | — | — | — | — | — | ✅ |
| 🔒 Encryption | 💾 | — | — | — | — | ✅ | — | — | ✅ | — |
| 🔀 Network Segmentation | 💰 ⚙️ | — | — | ✅ | — | — | ✅ | — | — | — |
| 🗄️ Backup & Recovery | 💰 | — | — | ✅ | — | — | — | ✅ | — | — |
| 👁️ Threat Detection | 💰 ⚙️ | — | — | — | — | — | ✅ | ✅ | — | — |
| 🛠️ Updates & Secure Coding | 💾 ⚙️ | — | ✅ | — | — | ✅ | — | — | — | — |
| 📚 Security Training | 💰 💾 | ✅ | — | — | — | — | — | — | — | ✅ |
| 📊 Continuous Monitoring | 💾 ⚙️ | — | — | — | — | — | ✅ | — | ✅ | — |
| 🌐 DDoS & Web Protection | 💾 ⚙️ | — | — | — | ✅ | ✅ | — | — | — | — |
| 📋 Policy & Procedure | 💰 💾 | — | — | — | — | — | — | ✅ | ✅ | — |

> Each defence stops **2 attacks**. Each attack can be stopped by **2–3 defences**: Phishing, DDoS and Social Engineering have 2, the rest 3.

---

## 6. Priorities

| Priority | Its attacks | Defences that protect it |
|----------|-------------|--------------------------|
| 💰 **Money** | Ransomware, Insider Threat, Social Engineering | 7: Endpoint Protection, MFA & Passkeys, Network Segmentation, Backup, Threat Detection, Security Training, Policy |
| 💾 **Data** | Phishing, SQL Injection, Data Exfiltration | 7: MFA & Passkeys, Encryption, Updates & Coding, Security Training, Continuous Monitoring, DDoS & Web, Policy |
| ⚙️ **Maintain Services** | Malware, DDoS, Zero-Day Exploit | 7: Firewall, Endpoint Protection, Network Segmentation, Threat Detection, Updates & Coding, Continuous Monitoring, DDoS & Web |

| Covers | Defences |
|--------|----------|
| 💰 + ⚙️ | Endpoint Protection, Network Segmentation, Threat Detection |
| 💰 + 💾 | MFA & Passkeys, Security Training, Policy & Procedure |
| 💾 + ⚙️ | Updates & Secure Coding, Continuous Monitoring, DDoS & Web Protection |
| ⚙️ | Firewall |
| 💾 | Encryption |
| 💰 | Backup & Recovery |

**In play**

- **The priorities are evenly matched:** 7 defences protect each one.
- **MFA & Passkeys and Security Training stop exactly the same attacks** (Phishing and Social Engineering): one is technology, one is people. Choosing both wastes a pick, which makes a good debrief point.
- **Firewall, Encryption and Backup & Recovery** protect only one priority each.
- **On the phone**, each card has three tags (Money, Data, Services): lit if protected, faded if not; solid blue for the player's 1st priority, outlined blue for their 2nd. Cards protecting the 1st priority are listed first, and a bar at the bottom shows which priorities their picks cover.
- **Telling the look-alikes apart:** Endpoint Protection is antivirus *on the device*; Threat Detection is an *alarm for the whole network* that spots unusual activity, from a new attack or someone inside; Continuous Monitoring is *CCTV for your data*, noticing information leaving.

**Debrief prompts**

- Which priority did you put first, and which of your defences protected it?
- Which attack caught most of the room out? What would your organisation do about it?
- Did anyone spend two picks on defences that do the same job? What would you swap?
- An email from the "boss" asks for gift cards, with no link or password. What stops that? (Checking the request another way: a phone call, or in person.)

**If someone challenges a matchup.** The game gives each card exactly two attacks, so a few are simplified. Say so, and use it in the debrief.

| Matchup | What to say |
|---------|-------------|
| Firewall stops DDoS | Only small floods. Large ones need defences upstream (your internet provider or a content delivery network): that's the DDoS & Web Protection card. |
| Encryption stops SQL injection | Only if the sensitive data inside the database is itself encrypted (and passwords hashed). The main fix is secure coding. |
| Threat Detection stops insider threat | It catches insiders by spotting unusual activity, such as mass deletion. |
| Security Training stops phishing | It helps, but nobody spots every phishing email. NCSC says training is often over-emphasised: technical measures such as MFA matter too. |
| Why doesn't Policy stop social engineering? | A "we never ask for your password" rule certainly helps. Cards are kept to two attacks each so that every priority is equally protected. |
| Why doesn't Encryption stop ransomware? | Attackers can simply encrypt your files again. Backups, updates and segmentation are what help. |

Further reading: [NCSC: malware and ransomware](https://www.ncsc.gov.uk/guidance/mitigating-malware-and-ransomware-attacks) · [NCSC: phishing](https://www.ncsc.gov.uk/guidance/phishing) · [NCSC: denial of service](https://www.ncsc.gov.uk/guidance/dos-upstream-defences) · [OWASP: SQL injection](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)

---

## 7. Score, places and awards

| Part | Weight | How it works |
|------|--------|--------------|
| Protecting priorities | **75%** | Attacks blocked, counted ×3 for your 1st priority, ×2 for your 2nd, ×1 for your 3rd, as a share of the most you could have scored. No priorities set means 0. |
| Speed | **25%** | How quickly your picks are complete each round, against the round length. Paused time is ignored. An unfinished round counts as the slowest. Priority time isn't scored. |
| ICO budget | — | Not scored. It decides who is still standing. |

**Places:** players still standing first, then highest score, fewest breaches, quickest picks.
**Awards** go by score, not place: Gold (78 and over), Silver (58 and over), otherwise Bronze.

---

## 8. ICO budget: three lives

| Start | After 1 breach | After 2 breaches | After 3 breaches |
|-------|----------------|------------------|------------------|
| **£300,000** | £200,000 | £100,000 | **£0: out of budget** |

There are three rounds, so nobody sits a round out. A player can only run out of budget on the final attack.

---

## Sound

| Sound | When |
|-------|------|
| Music (loop) | Big screen while players pick |
| Ding | Everyone has locked in |
| Two short tones | 15 seconds left on the big screen |
| Drumroll | Big screen attack scan (locks on at the drum hit) |
| Chime | Result revealed |
| Fanfare | Final results |
| Beeps and buzz | Phones: picking, and 15 and 5 seconds left if not locked in |

Colours and layout live in the style block at the top of each page in `public/`.

*Game data comes from `public/shared.js`.*
