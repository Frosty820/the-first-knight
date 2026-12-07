// Types shared between the client (screens) and the server (game brain).

// Stat changes a choice can cause. Missing keys mean "no change".
export type Effects = {
  hp?: number;
  gold?: number;
  str?: number;
  luck?: number;
  honour?: number;
  courage?: number;
};

// What happens when a choice resolves (either directly, or on a dice check).
export type Outcome = {
  effects?: Effects;
  goldDouble?: boolean; // gambler's card: double the knight's gold
  goldZero?: boolean; // gambler's card: lose all gold
  result: string;
};

export type Choice = {
  label: string;
  requiresGold?: number;
  effects?: Effects; // simple choice: fixed outcome
  result?: string;
  check?: { stat: 'str' | 'luck' | 'honour' | 'courage'; difficulty: number };
  success?: Outcome;
  fail?: Outcome;
};

export type Card = {
  id: string;
  type: string;
  dayInterval?: number;
  title: string;
  text: string;
  choices: Choice[];
};

export type Knight = {
  name: string;
  run: number;
  dayBorn: number;
  hp: number;
  gold: number;
  str: number;
  luck: number;
  honour: number;
  courage: number;
};

export type YesterdayResult = {
  cardTitle: string;
  winningLabel: string;
  resultText: string;
  winningPercent: number;
  effectsText?: string;
};

// Everything the client needs to draw today's screen.
export type TodayResponse = {
  day: number;
  card: Card;
  knight: Knight;
  knightTitle: string;
  voteCounts: number[];
  totalVotes: number;
  myVote: number | null;
  myStreak: number;
  yesterday: YesterdayResult | null;
  username: string;
};

export type VoteRequest = {
  choice: number;
  day: number; // the day the client thinks it is voting on (stale-screen guard)
};
