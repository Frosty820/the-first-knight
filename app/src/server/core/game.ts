// The game brain: knight state, daily cards, voting, and daily resolution.
// Everything here runs on Reddit's servers. State lives in Redis as simple
// keys: strings and JSON blobs (plenty for a daily community game).

import { redis } from '@devvit/web/server';
import type { Card, Knight, Outcome, YesterdayResult } from '../../shared/api';
import { cards, bosses, variants } from '../content/content';

const DAY_MS = 60 * 1000; // TEST ONLY: 1-minute days. Revert to 24*60*60*1000 before upload.

export const defaultKnight = (): Knight => ({
  name: 'Sir Snoo',
  run: 1,
  dayBorn: 1,
  hp: 10, // a life pool, not a stat — at 0 the knight dies
  gold: 0,
  str: 0,
  luck: 0,
  honour: 0,
  courage: 0,
});

// ---- Small Redis helpers (JSON in / JSON out) ----

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await redis.set(key, JSON.stringify(value));
}

// ---- Time and deck ----

// The day the app was first played. Day 1 starts then; a new day starts
// every 24h from that moment.
export async function getStart(): Promise<number> {
  const existing = await redis.get('meta:start');
  if (existing) return parseInt(existing);
  const now = Date.now();
  await redis.set('meta:start', String(now));
  return now;
}

export function currentDay(start: number): number {
  return Math.floor((Date.now() - start) / DAY_MS) + 1;
}

// Pick today's card. Every 7th day is a boss; other days cycle the deck.
// Deterministic: every player worldwide sees the same card on the same day.
export function cardForDay(day: number): Card {
  if (day % 7 === 0) return bosses[Math.floor(day / 7 - 1) % bosses.length]!;
  const regularDay = day - Math.floor(day / 7);
  return cards[(regularDay - 1) % cards.length]!;
}

// Swap {enemy} / {location} tokens for words chosen by the day number,
// so the same card reads differently on different runs.
export function fillVariants(card: Card, day: number): Card {
  const pick = (list: string[], offset: number) => list[(day + offset) % list.length]!;
  const fill = (text: string) =>
    text
      .replaceAll('{enemy}', pick(variants.enemy ?? ['bandit'], 0))
      .replaceAll('{location}', pick(variants.location ?? ['Millbrook'], 3))
      .replaceAll('{loot}', pick(variants.loot ?? ['pouch of coins'], 5));
  return { ...card, title: fill(card.title), text: fill(card.text) };
}

// ---- Knight state ----

export async function getKnight(): Promise<Knight> {
  return (await readJson<Knight>('knight')) ?? defaultKnight();
}

export function titleFor(k: Knight): string {
  const honour = k.honour >= 3 ? 'the Just' : k.honour <= -3 ? 'the Merciless' : '';
  const courage = k.courage >= 3 ? 'the Bold' : k.courage <= -3 ? 'the Wary' : '';
  if (k.honour >= 3 && k.courage <= -3) return 'the Kind Coward';
  if (honour && courage) return `${honour} and ${courage}`;
  return honour || courage || 'the Undecided';
}

// Apply an outcome's stat changes and return a human-readable summary
// like "-2 HP, +15 gold, -2 courage" for the results banner.
function applyOutcome(k: Knight, outcome: Outcome): string {
  const e = outcome.effects ?? {};
  const changes: string[] = [];
  for (const [stat, value] of Object.entries(e)) {
    if (value) changes.push(`${value > 0 ? '+' : ''}${value} ${stat}`);
  }
  k.hp += e.hp ?? 0;
  k.gold += e.gold ?? 0;
  k.str += e.str ?? 0;
  k.luck += e.luck ?? 0;
  k.honour += e.honour ?? 0;
  k.courage += e.courage ?? 0;
  if (outcome.goldDouble) {
    k.gold *= 2;
    changes.push('gold doubled');
  }
  if (outcome.goldZero) {
    k.gold = 0;
    changes.push('all gold lost');
  }
  k.gold = Math.max(0, k.gold);
  k.honour = Math.max(-10, Math.min(10, k.honour));
  k.courage = Math.max(-10, Math.min(10, k.courage));
  return changes.join(', ');
}

// Deterministic d6: same day + choice always gives the same roll.
function rollD6(day: number, choiceIndex: number): number {
  return ((day * 13 + choiceIndex * 7) % 6) + 1;
}

// ---- Voting ----

export async function voteCounts(day: number, numChoices: number): Promise<number[]> {
  const hash = await redis.hGetAll(`day:${day}:votes`);
  return Array.from({ length: numChoices }, (_, i) => parseInt(hash[String(i)] ?? '0'));
}

export async function castVote(day: number, userId: string, choice: number): Promise<boolean> {
  const voterKey = `day:${day}:voted:${userId}`;
  const existing = await redis.get(voterKey);
  if (existing !== undefined && existing !== null) return false; // one vote per day
  await redis.set(voterKey, String(choice));
  await redis.hIncrBy(`day:${day}:votes`, String(choice), 1);
  return true;
}

export async function myVote(day: number, userId: string): Promise<number | null> {
  const raw = await redis.get(`day:${day}:voted:${userId}`);
  return raw === undefined || raw === null ? null : parseInt(raw);
}

// ---- Voting streaks (the "come back tomorrow" hook) ----

export async function getStreak(userId: string): Promise<number> {
  return parseInt((await redis.get(`user:${userId}:streak`)) ?? '0');
}

// Called only when a vote is accepted: continue the streak if the player
// voted yesterday too, otherwise restart it at 1.
export async function bumpStreak(day: number, userId: string): Promise<void> {
  const lastDay = parseInt((await redis.get(`user:${userId}:lastVoteDay`)) ?? '0');
  const streak = lastDay === day - 1 ? (await getStreak(userId)) + 1 : 1;
  await redis.set(`user:${userId}:streak`, String(streak));
  await redis.set(`user:${userId}:lastVoteDay`, String(day));
}

// ---- Daily resolution ----
// No cron job: whenever someone opens the game, any unresolved past days
// get resolved in order. Majority vote wins; ties go to the first choice.

export async function resolveDay(day: number, knight: Knight): Promise<YesterdayResult> {
  const card = fillVariants(cardForDay(day), day);
  const counts = await voteCounts(day, card.choices.length);
  const total = counts.reduce((a, b) => a + b, 0);

  // Nobody voted: the knight rests. The story still moves on.
  let winning = 0;
  if (total > 0) {
    counts.forEach((count, i) => {
      if (count > counts[winning]!) winning = i;
    });
  }
  const choice = card.choices[winning]!;

  let outcome: Outcome;
  if (choice.check) {
    const stat = knight[choice.check.stat];
    const roll = rollD6(day, winning);
    outcome = roll + stat >= choice.check.difficulty ? choice.success! : choice.fail!;
    outcome = {
      ...outcome,
      result: `(Rolled ${roll} + ${choice.check.stat} ${stat} vs ${choice.check.difficulty}) ${outcome.result}`,
    };
  } else {
    outcome = { effects: choice.effects, result: choice.result ?? 'The day passes.' };
  }
  if (total === 0) {
    outcome = { result: 'No votes came in. The knight camps quietly and the realm waits.' };
  }

  const effectsText = applyOutcome(knight, outcome);

  const result: YesterdayResult = {
    cardTitle: card.title,
    winningLabel: choice.label,
    resultText: outcome.result,
    winningPercent: total > 0 ? Math.round((counts[winning]! / total) * 100) : 0,
    effectsText,
  };

  // Mob-morality garnish: name the minority so the comments have something
  // to argue about.
  const losingPercent = 100 - result.winningPercent;
  if (total > 1 && losingPercent > 0) {
    result.resultText += ` The ${losingPercent}% who voted otherwise are suspiciously quiet in the comments today.`;
  }

  // Death: record the obituary, then a new knight begins tomorrow.
  if (knight.hp <= 0) {
    const days = day - knight.dayBorn + 1;
    const obituary = `${knight.name} ${titleFor(knight)} — survived ${days} day${days === 1 ? '' : 's'} of run ${knight.run}. Final chapter: "${card.title}".`;
    const memorial = (await readJson<string[]>('memorial')) ?? [];
    memorial.unshift(obituary);
    await writeJson('memorial', memorial.slice(0, 50));
    knight = defaultKnight();
    knight.run += 1;
    knight.dayBorn = day + 1;
    knight.name = `Sir Snoo ${knight.run}`;
  }

  await writeJson('knight', knight);
  await writeJson(`day:${day}:resolved`, result);
  return result;
}

// Bring the game up to date: resolve every past day that has no result yet.
export async function catchUp(start: number): Promise<{ knight: Knight; yesterday: YesterdayResult | null }> {
  const today = currentDay(start);
  let knight = await getKnight();
  let yesterday: YesterdayResult | null = null;
  const lastResolved = parseInt((await redis.get('meta:lastResolved')) ?? '0');
  for (let day = lastResolved + 1; day < today; day++) {
    yesterday = await resolveDay(day, knight);
    await redis.set('meta:lastResolved', String(day));
    // Re-read: resolveDay may have replaced the knight after a death.
    knight = (await getKnight())!;
  }
  return { knight: await getKnight(), yesterday };
}
