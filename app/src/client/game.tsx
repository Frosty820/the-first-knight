import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Choice, TodayResponse } from '../shared/api';

// Small print under each choice button: the trade-offs, visible BEFORE you
// vote. The big label stays clean; the consequences live here.
const statNames: Record<string, string> = {
  str: 'strength',
  luck: 'luck',
  honour: 'honour',
  courage: 'courage',
  hp: 'HP',
  gold: 'gold',
};

const effectHint = (choice: Choice): string => {
  const parts: string[] = [];
  if (choice.requiresGold) parts.push(`needs ${choice.requiresGold}g`);
  for (const [stat, value] of Object.entries(choice.effects ?? {})) {
    if (value) parts.push(`${value > 0 ? '+' : ''}${value} ${statNames[stat] ?? stat}`);
  }
  if (choice.check) parts.push(`🎲 risky — ${statNames[choice.check.stat] ?? choice.check.stat} decides`);
  return parts.join(' · ');
};

// Labels in the content files carry "(−2 HP)" etc; the hint row replaces them.
const cleanLabel = (label: string): string => label.replace(/\s*\([^)]*\)/g, '');

export const App = () => {
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/today')
      .then((res) => res.json())
      .then((json: TodayResponse) => setData(json))
      .catch(() => setError('Could not load today. Try refreshing.'));
  }, []);

  const vote = async (choice: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice, day: data?.day }),
      });
      const json = await res.json();
      if (res.ok) {
        setData(json as TodayResponse);
      } else {
        // e.g. the day rolled over: reload the fresh card instead of voting blind
        const fresh = await fetch('/api/today');
        setData((await fresh.json()) as TodayResponse);
      }
    } catch {
      setError('Vote failed. Try again.');
    }
    setBusy(false);
  };

  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;
  if (!data) return <p className="p-6 text-center">Loading the realm…</p>;

  const { card, knight, day } = data;
  const isBoss = card.type === 'boss';

  return (
    <div className="flex flex-col items-center min-h-screen gap-4 p-6 bg-white dark:bg-gray-900">
      {/* Run identity + knight status */}
      <div className="text-sm text-center text-gray-500 dark:text-gray-400">
        Run {knight.run} · Day {day} · {knight.name} {data.knightTitle}
      </div>
      <div className="text-sm text-center text-gray-500 dark:text-gray-400">
        ❤️ {knight.hp} · 🪙 {knight.gold} · 💪 {knight.str} · 🍀 {knight.luck} · 🕊️{' '}
        {knight.honour} honour · 🦁 {knight.courage} courage
      </div>
      {data.myStreak > 0 && (
        <div className="text-sm text-gray-500 dark:text-gray-400">
          🔥 Your voting streak: {data.myStreak} day{data.myStreak === 1 ? '' : 's'}
        </div>
      )}

      {/* How yesterday turned out */}
      {data.yesterday && (
        <div className="max-w-md rounded-lg bg-amber-50 dark:bg-gray-800 p-3 text-sm text-gray-700 dark:text-gray-300">
          <b>Yesterday — {data.yesterday.cardTitle}:</b> {data.yesterday.winningPercent}% chose
          “{data.yesterday.winningLabel}”. {data.yesterday.resultText}
          {data.yesterday.effectsText && (
            <div className="mt-1 font-medium">Effects: {data.yesterday.effectsText}</div>
          )}
        </div>
      )}

      {isBoss && (
        <div className="rounded-lg bg-red-600 text-white font-bold px-4 py-1">
          👹 BOSS DAY — high stakes
        </div>
      )}

      <h1 className="text-2xl font-bold text-center text-gray-900 dark:text-white">
        {card.title}
      </h1>
      <p className="text-base text-center text-gray-700 dark:text-gray-300 max-w-md">
        {card.text}
      </p>

      {data.myVote === null ? (
        <div className="flex flex-col gap-3 w-full max-w-md">
          {card.choices.map((choice, i) => (
            <button
              key={choice.label}
              disabled={busy}
              className="bg-[#d93900] text-white rounded-lg px-4 py-3 cursor-pointer hover:bg-[#c23300] disabled:opacity-50"
              onClick={() => void vote(i)}
            >
              <span className="block">{cleanLabel(choice.label)}</span>
              {effectHint(choice) && (
                <span className="block text-xs opacity-80">{effectHint(choice)}</span>
              )}
            </button>
          ))}
          <p className="text-center text-sm text-gray-500 dark:text-gray-400">
            {data.totalVotes} {data.totalVotes === 1 ? 'vote' : 'votes'} so far today
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 w-full max-w-md">
          <p className="text-lg text-center text-gray-900 dark:text-white">
            ⚔️ You voted: <b>{card.choices[data.myVote]?.label}</b>
          </p>
          {card.choices.map((choice, i) => (
            <div key={choice.label} className="text-sm text-gray-600 dark:text-gray-300">
              {choice.label} — {data.voteCounts[i] ?? 0} votes
              {data.totalVotes > 0 &&
                ` (${Math.round(((data.voteCounts[i] ?? 0) / data.totalVotes) * 100)}%)`}
            </div>
          ))}
          <p className="text-center text-gray-500 dark:text-gray-400">
            The realm decides when the day turns. Defend your choice in the comments below ↓
          </p>
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
