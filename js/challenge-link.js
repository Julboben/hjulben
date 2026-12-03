// @ts-check
// Challenge links (index.html#race=official:the-orchard&rider=Tester), sent
// with a shared run: they dare a friend to race the rider's best on a shipped
// trail as a ghost. Only the trail's id and the rider's name travel; the run
// comes from the world board, so the link stays short and races their best
// as it is when the friend opens it.

const TRAIL_KEY = 'race';
const RIDER_KEY = 'rider';

/**
 * The challenge in a URL hash, or null when it has none.
 * @param {string} hash
 * @returns {{ trail: string, rider: string } | null}
 */
export function challengeFromHash(hash) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const trail = params.get(TRAIL_KEY), rider = params.get(RIDER_KEY);
  return trail && rider ? { trail, rider } : null;
}

/**
 * A link to the game at `base` that dares a friend to race `rider` on the
 * trail with the id `trail`. The id goes in as it is, as trail ids only use
 * characters a URL keeps (`official:the-orchard`), so the link reads well.
 * @param {string} base
 * @param {string} trail
 * @param {string} rider
 */
export function challengeUrl(base, trail, rider) {
  const url = new URL(base);
  url.search = '';
  url.hash = `${TRAIL_KEY}=${trail}&${RIDER_KEY}=${encodeURIComponent(rider)}`;
  return url.href;
}
