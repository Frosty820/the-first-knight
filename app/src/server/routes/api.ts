import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type { TodayResponse, VoteRequest } from '../../shared/api';
import {
  bumpStreak,
  cardForDay,
  castVote,
  catchUp,
  currentDay,
  fillVariants,
  getStart,
  getStreak,
  myVote,
  titleFor,
  voteCounts,
} from '../core/game';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

// Build the full "what should the player see?" response.
async function buildToday(userId: string): Promise<TodayResponse> {
  const start = await getStart();
  const { knight, yesterday } = await catchUp(start);
  const day = currentDay(start);
  const card = fillVariants(cardForDay(day), day);
  const counts = await voteCounts(day, card.choices.length);
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';

  return {
    day,
    card,
    knight,
    knightTitle: titleFor(knight),
    voteCounts: counts,
    totalVotes: counts.reduce((a, b) => a + b, 0),
    myVote: await myVote(day, userId),
    myStreak: await getStreak(userId),
    yesterday,
    username,
  };
}

api.get('/today', async (c) => {
  const userId = context.userId;
  if (!userId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Not logged in' }, 400);
  }
  try {
    return c.json<TodayResponse>(await buildToday(userId));
  } catch (error) {
    console.error('today error', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load today' }, 400);
  }
});

api.post('/vote', async (c) => {
  const userId = context.userId;
  if (!userId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Not logged in' }, 400);
  }
  try {
    const body = await c.req.json<VoteRequest>();
    const start = await getStart();
    const day = currentDay(start);
    const card = cardForDay(day);

    // The client voted on a card from a previous day (the day ticked over
    // while their screen was open). Reject so they can refresh instead.
    if (body.day !== day) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'A new day has begun! Refresh for the new card.' },
        400
      );
    }

    if (!Number.isInteger(body.choice) || body.choice < 0 || body.choice >= card.choices.length) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Invalid choice' }, 400);
    }

    const accepted = await castVote(day, userId, body.choice);
    if (!accepted) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Already voted today' }, 400);
    }
    await bumpStreak(day, userId);
    return c.json<TodayResponse>(await buildToday(userId));
  } catch (error) {
    console.error('vote error', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to vote' }, 400);
  }
});
