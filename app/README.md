# ⚔️ The First Knight

**One knight. Controlled by everyone. One vote a day.**

The First Knight is a daily community game for Reddit, built on Reddit's Developer Platform (Devvit). Every day, a shared knight faces one dilemma — a fight, a stranger, a temptation, a moral choice — and every player casts one vote on what the knight does. The majority decides. The knight's stats and personality change permanently based on the community's choices, until the knight dies and a new run begins.

It's *Reigns* meets *Twitch Plays Pokémon*, built natively for Reddit.

## How to play

1. Open today's post. The splash screen shows the game — tap **Cast your vote** to expand it.
2. Read today's card and the knight's status strip (HP, gold, strength, luck).
3. Tap one of the choices. **One vote per person per day.**
4. See the live vote split — what the rest of the realm is choosing.
5. Come back tomorrow: the banner at the top shows how yesterday turned out, including the winning vote percentage and the outcome (dice rolls included).

Every 7th day is a **boss card** with higher stakes. If the knight's HP reaches 0, an obituary is recorded on the memorial wall and a new knight begins a fresh run.

## The twist

The game is a social experiment in mob morality. The knight's personality — honour, courage, titles like *the Merciless* — is really the community's personality. Vote receipts ("61% chose to burn the village") are the content, and the comments are the arena.

## Tech

- **Frontend:** React 19 + TypeScript + Tailwind CSS (Devvit WebViews, `src/client/`)
- **Backend:** Node.js + Hono on Devvit's serverless platform (`src/server/`)
- **Storage:** Redis — knight state, per-day votes, one-vote-per-user enforcement, memorial wall
- **Content:** 12 dilemma/combat/temptation cards + 4 boss cards in `src/server/content/content.ts`, with `{enemy}` / `{location}` variation tokens
- **Daily resolution:** lazy — the first visit each day resolves the previous day (majority vote, deterministic seeded dice, stat effects, death and rebirth). No cron required.

## Run it locally (development)

```bash
npm install
npx devvit login
npm run dev        # starts a playtest in your test subreddit
```

Edit → save → refresh the playtest post. `npm run test:types` and `npm run lint` check the code; `npm run build` produces the production build.

## Project history

- Game concept, design document, and story content: Daniel A.
- Design doc and additional card drafts: `../DESIGN.md`, `../content/`
- Implementation: built on the official `devvit-template-react` template, developed with AI assistance (time-constrained hackathon; finals week).
- Entry for **Reddit's Game of the Day Hackathon** (November–December 2026).
