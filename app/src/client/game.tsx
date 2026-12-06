import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/api';

export const App = () => {
  // One piece of memory: everything the server told us about today.
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // On first load: ask the server for today's card, knight, and votes.
  useEffect(() => {
    void fetch('/api/today')
      .then((res) => res.json())
      .then((json: TodayResponse) => setData(json))
      .catch(() => setError('Could not load today. Try refreshing.'));
  }, []);

  // When a choice is tapped: send it to the server, then show the result.
  const vote = async (choice: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice }),
      });
      const json: TodayResponse = await res.json();
      if (res.ok) setData(json);
    } catch {
      setError('Vote failed. Try again.');
    }
    setBusy(false);
  };

  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;
  if (!data) return <p className="p-6 text-center">Loading the realm…</p>;

  const { card, knight, day } = data;

  return (
    <div className="flex flex-col items-center min-h-screen gap-4 p-6 bg-white dark:bg-gray-900">
      {/* The knight's status strip */}
      <div className="text-sm text-center text-gray-500 dark:text-gray-400">
        Day {day} · {knight.name} {data.knightTitle} · ❤️ {knight.hp} · 🪙 {knight.gold} ·
        💪 {knight.str} · 🍀 {knight.luck}
      </div>

      {/* How yesterday turned out */}
      {data.yesterday && (
        <div className="max-w-md rounded-lg bg-amber-50 dark:bg-gray-800 p-3 text-sm text-gray-700 dark:text-gray-300">
          <b>Yesterday — {data.yesterday.cardTitle}:</b> {data.yesterday.winningPercent}% chose
          “{data.yesterday.winningLabel}”. {data.yesterday.resultText}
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
              {choice.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2 w-full max-w-md">
          <p className="text-lg text-center text-gray-900 dark:text-white">
            ⚔️ You voted: <b>{card.choices[data.myVote]?.label}</b>
          </p>
          {/* Live vote split — the crowd's conscience, in numbers */}
          {card.choices.map((choice, i) => (
            <div key={choice.label} className="text-sm text-gray-600 dark:text-gray-300">
              {choice.label} — {data.voteCounts[i] ?? 0} votes
              {data.totalVotes > 0 &&
                ` (${Math.round(((data.voteCounts[i] ?? 0) / data.totalVotes) * 100)}%)`}
            </div>
          ))}
          <p className="text-center text-gray-500 dark:text-gray-400">
            The realm decides when the day turns.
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
