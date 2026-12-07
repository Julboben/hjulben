// Posts the new world records since yesterday to Slack every morning at 8:00
// in Copenhagen (see ../lib/record-digest.mjs for what it posts).
import { postRecordDigest } from '../lib/record-digest.mjs';

/** The hour it is now in Copenhagen, 0 to 23. */
const copenhagenHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: 'numeric', hourCycle: 'h23' }).format());

export default async (req, context) => {
  // Netlify runs schedules in UTC, and 8:00 in Copenhagen is 7:00 UTC in
  // winter and 6:00 in summer, so it runs at both and posts at the one that is 8:00.
  if (copenhagenHour() === 8) await postRecordDigest(context.site.url);
};

// Scheduled functions only run on the production deploy.
export const config = { schedule: '0 6,7 * * *' };
