import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: '⚔️ The First Knight — one knight, one vote a day',
  });
};
