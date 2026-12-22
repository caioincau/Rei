// The page in front of the game: its words, its language and the way into it. index.html runs this, not main.js: it
// needs little, so there is something to read while the game loads. Then main.js turns the Play buttons on.

import * as texts from './i18n.js';
import { Store } from './store.js';

const $ = (id) => document.getElementById(id);
const plays = document.querySelectorAll('.play');

/** Is this the page inside one of the game's own apps (desktop/, android/)? Each adds this name to the browser's. They open on the game itself. */
export const inApp = /\bAyanamiRaisingProjectApp\//.test(navigator.userAgent);
document.documentElement.classList.toggle('in-app', inApp);
/** The device's first language, which an app puts in the address. What the browser prefers begins, in an app, with a language the app has. */
const device = inApp && new URLSearchParams(location.search).get('device');

export const data = { scripts: {} }; // the game's tables, once main.js has them
export const store = new Store(data, () => localStorage);

function showPage() {
  texts.translate(document);
  document.documentElement.lang = texts.language().id;
  document.documentElement.style.setProperty('--font', texts.font());
  document.title = texts.text('ui:page.title');
  $('language').value = texts.language().id;
}

export function notice(id) {
  $('notice').textContent = id ? texts.text(id) : '';
}

export async function setLanguage(id) {
  try {
    await texts.choose(id);
    store.setOption('language', id);
    showPage();
    notice();
  } catch (error) {
    console.error(error);
    notice('ui:page.failed');
  }
}
$('language').addEventListener('change', ({ target }) => setLanguage(target.value));

/** The page has its words now. Resolves to the list of languages. */
export const page = texts.start(store.options.language, device ? [device] : undefined).then((languages) => {
  $('language').append(...languages.map(({ id, label }) => Object.assign(new Option(label, id), { lang: id })));
  showPage();
  if (inApp) return languages; // there the title only shows when the game has stopped
  $('arriving').hidden = true;
  $('start').hidden = false;
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); // the browser looked for it while it was hidden
  return languages;
});
page.catch(() => {}); // main.js waits for it too, and tells the player

/** The pictures further down get the line now. Before, they would hold up what Play waits for. */
function pictures() {
  document.querySelector('.front main').removeAttribute('data-wait');
  texts.translate(document);
}

/** The game can start: `play()` does it. Enter does it too, unless the visitor is reading already. An app starts it at once. */
export function ready(play) {
  for (const button of plays) {
    button.dataset.text = 'ui:front.play';
    button.textContent = texts.text('ui:front.play');
    button.disabled = false;
    button.addEventListener('click', play);
  }
  if (inApp) {
    $('arriving').hidden = true;
    play();
    return;
  }
  pictures();
  if (document.activeElement === document.body && scrollY === 0) $('begin').focus({ preventScroll: true, focusVisible: false });
}

/** The game cannot start: some of it did not come. What there is to read stays, front.css hides the Play buttons. */
export function failed() {
  $('arriving').hidden = true;
  $('offline').hidden = false;
  pictures();
}

/** From the page into the game, or back. */
export function showGame(on) {
  $('start').hidden = on;
  $('main').hidden = !on;
  scrollTo({ top: 0, behavior: 'instant' });
}

import('./main.js').catch((error) => {
  console.error(error);
  failed();
});
