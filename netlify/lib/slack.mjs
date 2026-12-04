// Posts news from the game to a Slack channel through an incoming webhook,
// SLACK_WEBHOOK_URL. Without it nothing is posted, so local runs and deploy
// previews stay quiet.

/** @type {((message: { text: string }) => Promise<void>) | null} */
let poster = null;

/** Swaps where posts go, for tests: `post` gets each message instead of Slack. */
export function useSlack(post) {
  poster = post;
}

/** Whether there is a channel to post to. */
export const slackConfigured = () => Boolean(poster || process.env.SLACK_WEBHOOK_URL);

/** Text with Slack's control characters escaped, so a rider's name can't make a link or a mention. */
export const slackText = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A run's time as the game writes it, e.g. 1:04.517. */
export function slackTime(seconds) {
  const ms = Math.round(seconds * 1000);
  return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
}

/** Posts `text` (Slack mrkdwn) to the channel, and throws when Slack doesn't take it. */
export async function postToSlack(text) {
  if (poster) return poster({ text });
  const res = await fetch(String(process.env.SLACK_WEBHOOK_URL), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Slack answered ${res.status}: ${await res.text()}`);
}
