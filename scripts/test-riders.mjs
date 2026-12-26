// Drives the Riders screen and the new rider's in headless Chrome against an
// account server of its own making, with passkeys from Chrome's virtual
// authenticator: logging in, the slots and what each offers, creating a rider offline and online,
// taking one online with its best run, and deleting one for good. The steps
// of the creator and deleting an offline rider are in test-menu.mjs.
//
//   node scripts/test-riders.mjs
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { openMenuPage } from './lib/menu-page.mjs';

const TOKEN = 'test.token';
const REMOTE = '00000000-0000-4000-8000-000000000001', LOCAL = '00000000-0000-4000-8000-000000000002', FRESH = '00000000-0000-4000-8000-000000000003';

/** What the server was asked, as `action name`, with the session it came with. */
const asked = [];
/** The name a passkey is being made for. */
let naming = '';
/** What the passkey being asked for has to sign. */
let challenge = '';
/** What was wrong with the passkeys' answers. */
const rejected = [];

/** Answers an account request: a status and what it says. */
async function accountServer(action, body, origin) {
  if (action === 'register-options') {
    naming = body.name;
    if (naming === 'Taken') return [409, { error: 'name taken' }];
    challenge = randomBytes(32).toString('base64url');
    return [200, { state: 'state', options: {
      challenge, rp: { name: 'Hjulben', id: 'localhost' },
      user: { id: Buffer.from(naming).toString('base64url'), name: naming, displayName: naming },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
      excludeCredentials: [], attestation: 'none',
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
    } }];
  }
  if (action === 'login-options') {
    challenge = randomBytes(32).toString('base64url');
    return [200, { state: 'state', options: { challenge, rpId: 'localhost', userVerification: 'preferred' } }];
  }
  if (['register', 'login', 'delete'].includes(action)) {
    const wrong = await wrongWith(body.response, action === 'register', origin);
    if (wrong) {
      rejected.push(`${action}: ${wrong}`);
      return [400, { error: 'passkey rejected' }];
    }
  }
  if (action === 'register') return [200, { token: TOKEN + naming, player: { id: naming === 'Local' ? LOCAL : FRESH, name: naming, rider: 'male' } }];
  if (action === 'login') return [200, { token: TOKEN, player: { id: REMOTE, name: 'Remote', rider: 'female' }, save: null, runs: [] }];
  if (action === 'delete') return [200, {}];
  return [204];
}

const bytesOf = text => Buffer.from(text, 'base64url');

/** What the real server would refuse in a passkey's answer; undefined when it is fine. */
async function wrongWith({ id, rawId, type, response }, isNew, origin) {
  const client = JSON.parse(bytesOf(response.clientDataJSON).toString());
  if (id !== rawId || type !== 'public-key') return 'not a passkey';
  if (client.type !== (isNew ? 'webauthn.create' : 'webauthn.get') || client.challenge !== challenge || client.origin !== origin) return `answers something else: ${JSON.stringify(client)}`;
  if (isNew) return bytesOf(response.attestationObject).includes(bytesOf(id)) && response.transports.includes('internal') ? undefined : 'not the new passkey';
  const { credential } = await send('WebAuthn.getCredential', { authenticatorId, credentialId: bytesOf(id).toString('base64') });
  const key = createPublicKey(createPrivateKey({ key: Buffer.from(credential.privateKey, 'base64'), format: 'der', type: 'pkcs8' }));
  const signed = Buffer.concat([bytesOf(response.authenticatorData), createHash('sha256').update(bytesOf(response.clientDataJSON)).digest()]);
  if (!verify('sha256', signed, key, bytesOf(response.signature))) return 'a wrong signature';
  return response.userHandle === bytesOf(credential.userHandle).toString('base64url') ? undefined : 'another rider';
}

const { check, finish, load, page, send } = await openMenuPage('Riders test', async response => {
  const { url, headers, method } = response.req;
  const { pathname } = new URL(url, 'http://localhost');
  const body = await new Response(response.req).json().catch(() => null);
  if (pathname === '/api/leaderboard' && method === 'POST') {
    asked.push(`run ${headers.authorization}`);
    response.end(JSON.stringify({ rank: 1, total: 1, time: 42, best: 42, improved: true, record: true, runs: [], near: [] }));
    return;
  }
  const action = pathname.replace('/api/account/', '');
  if (['register-options', 'login', 'delete'].includes(action)) asked.push([action, body.name, headers.authorization].filter(Boolean).join(' '));
  const [status, answer] = await accountServer(action, body, headers.origin);
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(answer && JSON.stringify(answer));
});

// A device that confirms every passkey, and has one for the rider who logs in.
await send('WebAuthn.enable');
const { authenticatorId } = await send('WebAuthn.addVirtualAuthenticator', { options: {
  protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
} });
await send('WebAuthn.addCredential', { authenticatorId, credential: {
  credentialId: randomBytes(16).toString('base64'), isResidentCredential: true, rpId: 'localhost', signCount: 0,
  userHandle: Buffer.from('Remote').toString('base64'),
  privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
} });

/** Ways to come between the game and the passkeys, and what the screens show. */
const RIDERS = `
  const { credentials } = navigator, ways = ['create', 'get'];
  // Set on the object itself, these hide the browser's own until deleted.
  const refusePasskeys = () => { for (const way of ways) credentials[way] = async () => { throw new DOMException('Cancelled', 'NotAllowedError'); }; };
  // A password manager's look-alike of a credential: it has the fields, but the browser's own methods throw on it.
  const lookAlikePasskeys = () => { for (const way of ways) credentials[way] = async options => {
    const { id, rawId, type, response } = await CredentialsContainer.prototype[way].call(credentials, options);
    const fields = { id, rawId, type, response, authenticatorAttachment: 'platform', getClientExtensionResults: () => ({}) };
    return Object.create(PublicKeyCredential.prototype, Object.getOwnPropertyDescriptors(fields));
  }; };
  const ownPasskeys = () => { for (const way of ways) delete credentials[way]; };
  const text = id => document.getElementById(id).textContent;
  const shown = id => !document.getElementById(id).hidden;
  const row = index => document.querySelectorAll('#save-slots .save-slot-row')[index];
  const label = index => row(index).querySelector('.save-label').textContent;
  const names = () => [...document.querySelectorAll('#save-slots strong')].map(name => name.textContent);
  const pressed = name => document.querySelector('[data-' + name + '][aria-pressed="true"]')?.getAttribute('data-' + name);
  const step = () => shown('new-save-identity-step') ? 1 : 2;
  const status = async (id, start) => {
    await t.until(() => text(id).startsWith(start), id + ' to say ' + start);
    return { text: text(id), error: document.getElementById(id).classList.contains('error') };
  };`;

// --- A first visit: the new rider's screen, and logging in from it -------------
await load(1280, 800);
const first = await page(`
  ${RIDERS}
  t.click('menu-first-ride'); await t.frames(3);
  const open = { view: t.view(), slot: text('new-save-slot-label'), mode: pressed('save-mode'), ghost: shown('save-ghost'), picked: pressed('save-ghost'), selected: t.selected(), marked: t.marked() };
  document.querySelector('[data-save-mode="offline"]').click();
  const offline = { mode: pressed('save-mode'), ghost: shown('save-ghost'), help: text('save-mode-help') };
  document.querySelector('#menu-save-view [data-menu-back]').click(); await t.frames(3);
  const back = t.view();
  t.click('menu-first-ride'); await t.frames(3);
  const again = pressed('save-mode');
  refusePasskeys();
  t.click('save-login-button');
  const busy = document.getElementById('save-login-button').disabled && document.getElementById('create-save').disabled;
  const cancelled = await status('save-login-status', 'Passkey');
  const freed = !document.getElementById('save-login-button').disabled;
  ownPasskeys();
  t.click('save-login-button');
  await t.until(() => t.view() === 'home', 'the login');
  return { open, offline, back, again, busy, cancelled, freed, progress: text('active-save-progress') };`);
check('a first rider starts online, on the name, with a ghost to pick', first.open.view === 'save' && first.open.slot === 'SAVE SLOT 1' && first.open.mode === 'online' && first.open.ghost && Boolean(first.open.picked) && first.open.selected === 'new-save-name' && !first.open.marked, JSON.stringify(first));
check('Offline has no ghost to pick and says what it means', first.offline.mode === 'offline' && !first.offline.ghost && first.offline.help.startsWith('Stays in this browser only'), JSON.stringify(first));
check('Back leads home, and the next rider starts online again', first.back === 'home' && first.again === 'online', JSON.stringify(first));
check('a passkey cancelled says so and can be tried again', first.busy && first.cancelled.error && first.cancelled.text === 'Passkey cancelled.' && first.freed, JSON.stringify(first));
check('logging in takes the rider home', first.progress.startsWith('Remote · '), JSON.stringify(first));

// --- The slots, and a rider created offline from one ----------------------------
const slots = await page(`
  ${RIDERS}
  t.click('menu-riders'); await t.frames(3);
  const list = { names: names(), label: label(0), avatar: Boolean(row(0).querySelector('.save-avatar canvas')), detail: row(0).querySelector('.save-slot-copy > small').textContent, link: row(0).querySelector('.link-save').textContent, empty: row(1).querySelectorAll('button').length, picked: row(0).querySelector('.save-slot').matches('.menu-selected[aria-pressed="true"]') };
  row(1).querySelector('.save-slot').click(); await t.frames(3);
  const creator = { view: t.view(), slot: text('new-save-slot-label'), marked: t.marked() };
  document.querySelector('#menu-save-view [data-menu-back]').click(); await t.frames(3);
  const back = t.view();
  row(1).querySelector('.save-slot').click(); await t.frames(3);
  document.querySelector('[data-save-mode="offline"]').click();
  document.getElementById('new-save-name').value = 'Local';
  // Done in the editor meanwhile, which has no rider of its own.
  const { reportEditorFeat } = await import('/js/trails.js');
  reportEditorFeat('share');
  t.click('new-save-next'); await t.frames(3);
  t.click('create-save'); await t.frames(3);
  const { session } = await import('/js/state.js');
  return { list, creator, back, created: { view: t.view(), ride: shown('how-ride-bar'), slot: session.activeSaveSlot, name: session.saveGame.name, online: session.saveGame.online, achievements: Object.keys(session.saveGame.achievements).length } };`);
check('Riders lists the slots, the active one picked, and what each offers', slots.list.names[0] === 'Remote, female' && slots.list.names[1] === 'NEW RIDER' && slots.list.label === 'SLOT 1 · ACTIVE · ONLINE' && slots.list.avatar && slots.list.detail.startsWith('1 / ') && slots.list.link === 'DELETE ONLINE' && slots.list.empty === 1 && slots.list.picked, JSON.stringify(slots));
check('an empty slot starts a new rider, and Back leads to Riders', slots.creator.view === 'save' && slots.creator.slot === 'SAVE SLOT 2' && slots.creator.marked === 'menu-riders' && slots.back === 'riders', JSON.stringify(slots));
check('a rider created offline is the active one, shown How to play before the first ride', slots.created.view === 'how' && slots.created.ride && slots.created.slot === 1 && slots.created.name === 'Local' && !slots.created.online, JSON.stringify(slots));
check('with the achievements that waited in the editor for a rider', slots.created.achievements === 1, JSON.stringify(slots));

// --- Taking the offline rider online, with its best run ---------------------------
await page(`
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js'), { RIDE_VERSION } = await import('/js/ride.js');
  const key = trailKey(officialTrailEntries[0]);
  storage.saveBest(1, key, 42, trails.length);
  storage.saveGhost(key, { time: 42, splits: [], startStep: 0, seed: 1, inputs: [], physics: RIDE_VERSION });`);
await load(1280, 800);
const online = await page(`
  ${RIDERS}
  t.click('menu-riders'); await t.frames(3);
  const before = { label: label(1), link: row(1).querySelector('.link-save').textContent };
  refusePasskeys();
  row(1).querySelector('.link-save').click();
  const cancelled = await status('riders-status', 'Passkey');
  ownPasskeys();
  row(1).querySelector('.link-save').click();
  const done = await status('riders-status', 'Local is online. 1');
  return { before, cancelled, done, label: label(1), link: row(1).querySelector('.link-save').textContent, enabled: !row(1).querySelector('.link-save').disabled };`);
check('an offline rider can go online', online.before.label === 'SLOT 2 · ACTIVE · OFFLINE' && online.before.link === 'GO ONLINE', JSON.stringify(online));
check('unless the passkey is cancelled', online.cancelled.error && online.cancelled.text === 'Passkey cancelled.', JSON.stringify(online));
check('and its best run is sent', online.done.text === 'Local is online. 1 best run is on the world leaderboard.' && !online.done.error && online.label === 'SLOT 2 · ACTIVE · ONLINE' && asked.includes(`run Bearer ${TOKEN}Local`), JSON.stringify({ online, asked }));
check('and it can be deleted online from then on', online.link === 'DELETE ONLINE' && online.enabled, JSON.stringify(online));

// --- Deleting it for good moves on to the rider left -------------------------------
const erased = await page(`
  ${RIDERS}
  row(1).querySelector('.delete-online').click(); await t.frames(3);
  const question = { title: text('ask-confirm-title'), selected: t.selected() };
  t.click('ask-confirm-yes');
  const done = await status('riders-status', 'Local has been deleted');
  const { session } = await import('/js/state.js');
  return { question, done, names: names(), label: label(0), active: session.activeSaveSlot };`);
check('deleting online asks first, with Keep picked', erased.question.title === 'Delete Local for good?' && erased.question.selected === 'ask-confirm-no', JSON.stringify(erased));
check('then deletes the rider everywhere and moves on to the one left', !erased.done.error && erased.names[1] === 'NEW RIDER' && erased.label === 'SLOT 1 · ACTIVE · ONLINE' && erased.active === 0 && asked.includes(`delete Bearer ${TOKEN}Local`), JSON.stringify({ erased, asked }));

// --- A signed-out rider logs back into their own slot; picking a rider goes home ----
await page(`
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(1, {}, trails.length, 'Spare');
  storage.saveActiveSlot(0);
  storage.clearSaveToken(0, trails.length);`);
await load(1280, 800);
const signedOut = await page(`
  ${RIDERS}
  t.click('menu-riders'); await t.frames(3);
  const before = { label: label(0), link: row(0).querySelector('.link-save').textContent };
  row(1).querySelector('.save-slot').click(); await t.frames(3);
  const picked = { view: t.view(), progress: text('active-save-progress') };
  t.click('menu-riders'); await t.frames(3);
  lookAlikePasskeys();
  row(0).querySelector('.link-save').click();
  await t.until(() => t.view() === 'home', 'the login');
  ownPasskeys();
  t.click('menu-riders'); await t.frames(3);
  return { before, picked, label: label(0), names: names() };`);
check('a signed-out rider is offered a login', signedOut.before.label === 'SLOT 1 · ACTIVE · SIGNED OUT' && signedOut.before.link === 'LOG IN', JSON.stringify(signedOut));
check('picking another rider rides as them', signedOut.picked.view === 'home' && signedOut.picked.progress.startsWith('Spare · '), JSON.stringify(signedOut));
check('and the login, here with a password manager\'s passkey, goes back into the rider\'s own slot', signedOut.label === 'SLOT 1 · ACTIVE · ONLINE' && signedOut.names.slice(0, 2).join() === 'Remote, female,Spare, male', JSON.stringify(signedOut));

// --- A rider created online ----------------------------------------------------------
const created = await page(`
  ${RIDERS}
  row(2).querySelector('.save-slot').click(); await t.frames(3);
  const name = document.getElementById('new-save-name');
  name.value = 'Taken';
  t.click('new-save-next'); await t.frames(3);
  const styled = step();
  t.click('create-save');
  const taken = { ...await status('save-status', 'That name is taken'), step: step(), invalid: name.getAttribute('aria-invalid'), focused: document.activeElement === name };
  name.value = 'Fresh';
  t.click('new-save-next'); await t.frames(3);
  document.querySelector('[data-save-ghost][aria-pressed="false"]').click();
  const ghost = pressed('save-ghost');
  t.click('create-save');
  await t.until(() => document.getElementById('menu-screen').hidden, 'the first ride');
  const { session } = await import('/js/state.js');
  return { styled, taken, ghost, slot: session.activeSaveSlot, name: session.saveGame.name, online: session.saveGame.online, raced: session.saveGame.ghost, trail: session.activeTrail.index };`);
check('a name already taken leads back to it', created.styled === 2 && created.taken.error && created.taken.step === 1 && created.taken.invalid === 'true' && created.taken.focused, JSON.stringify(created));
check('a rider created online rides the first trail, with the ghost picked', created.slot === 2 && created.name === 'Fresh' && created.online && created.raced === created.ghost && created.trail === 0, JSON.stringify(created));

check('every passkey\'s answer is one the server can verify', rejected.length === 0, JSON.stringify(rejected));

await finish();
