// @ts-check
// The local dev server (scripts/dev.mjs) marks every file it serves with
// this header, so the game can tell it from static hosting without asking
// for anything that only exists locally. The value says whether the page may
// save trail files through the server's API.
export const DEV_SERVER_HEADER = 'X-Hjulben-Dev-Server';
/** The page is on localhost, where the trail API accepts writes. */
export const DEV_SERVER_WRITABLE = 'writable';
/** The page is on another device on the network, which the trail API refuses. */
export const DEV_SERVER_READ_ONLY = 'read-only';

/**
 * Answered by the dev server alone, with its header, so a page on a
 * developer's machine can ask whether the server is running now. The
 * offline cache keeps serving the page after the server stops, and every
 * cached file still carries the header it was fetched with.
 */
export const DEV_SERVER_PING = '/api/ping';

/** This computer, or a private network address such as a phone testing over Wi-Fi. */
export const isDevHost = host =>
  ['localhost', '127.0.0.1', '[::1]'].includes(host) ||
  (/^\d+\.\d+\.\d+\.\d+$/.test(host) && /^(10|127)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) ||
  host.endsWith('.local');
