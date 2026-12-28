// LOG-Seite: fragt mit dem Passwort beim Server nach. Es bleibt nur im Speicher dieser Seite und ist nach dem Schließen weg.
const $ = (id) => document.getElementById(id);
const REFRESH = 10000;
const GAP = 30 * 60000; // nach so langer Pause beginnt ein neuer Besuch

const events = new Map(); // id -> Eintrag
let songs = [];
let password = '';

async function ask(extra) {
  const response = await fetch('../api/admin', { method: 'POST', body: JSON.stringify({ password, ...extra }) }).catch(() => { throw new Error('Kein Netz.'); });
  const data = response.headers.get('content-type')?.includes('json') ? await response.json() : { error: 'Das LOG gibt es nur auf der Seite mit Server.' };
  if (!response.ok) throw new Error(response.status === 429 ? 'Zu viele falsche Versuche. In einer Stunde geht es wieder.' : data.error);
  for (const event of data.events) events.set(event.id, event);
  ({ songs } = data);
  return data;
}

function make(tag, text, ...children) {
  const el = document.createElement(tag);
  if (text) el.textContent = text; // nie als HTML, denn Namen und Titel kommen von Fremden
  el.append(...children);
  return el;
}
const day = (at) => new Date(at).toLocaleDateString('de', { weekday: 'short', day: '2-digit', month: '2-digit' });
const clock = (at) => new Date(at).toLocaleTimeString('de');

/** Einträge desselben Geräts ohne längere Pause bilden einen Besuch, der neueste steht oben. */
function visits(list) {
  const found = [];
  for (const event of list) {
    const visit = found.find((v) => v.ip === event.ip && v.device === event.device && v.name === event.name && v.events.at(-1).at - event.at < GAP);
    if (visit) visit.events.push(event);
    else found.push({ ...event, events: [event] });
  }
  return found;
}

function render() {
  const wanted = $('filter').value.trim().toLowerCase();
  const list = [...events.values()].sort((a, b) => b.at - a.at || b.id - a.id)
    .filter(({ name, device, ip, what }) => `${name} ${device} ${ip} ${what}`.toLowerCase().includes(wanted));
  $('visits').replaceChildren(...visits(list).map((v) => make('article', '',
    make('b', v.name || 'Ohne Namen'), make('small', `${v.device} · IP ${v.ip}`), make('small', day(v.at)),
    make('ul', '', ...v.events.map(({ at, what }) => make('li', '', make('time', clock(at)), make('span', what)))))));
  if (!list.length) $('visits').append(make('p', 'Noch nichts da.'));
  $('songs').replaceChildren(...songs.map((song) => {
    const remove = make('button', 'Löschen');
    remove.className = 'quiet';
    remove.setAttribute('aria-label', `${song.title} löschen`);
    remove.addEventListener('click', () => { if (confirm(`„${song.title}“ für alle löschen?`)) update({ remove: song.id }); });
    const item = make('li', '', make('div', '', make('b', song.title), make('small', `${song.name || 'Ohne Namen'} · IP ${song.ip}`), make('small', `${day(song.at)}, ${clock(song.at)}`)), remove);
    item.className = 'song';
    return item;
  }));
  if (!songs.length) $('songs').append(make('li', 'Noch keine.'));
}

async function update(extra) {
  try {
    const data = await ask(extra);
    $('note').textContent = '';
    render();
    return data;
  } catch (error) {
    $('note').textContent = error.message;
    return undefined;
  }
}

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  password = $('password').value;
  if (!await update()) return;
  $('login').hidden = true;
  $('inside').hidden = false;
  setInterval(() => { if (!document.hidden) update(); }, REFRESH);
});
$('filter').addEventListener('input', render);
$('older').addEventListener('click', async () => {
  const data = await update({ before: Math.min(...events.keys()) });
  if (data) $('older').hidden = !data.events.length;
});
