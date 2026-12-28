// LOG-Seite: fragt mit dem Passwort beim Server nach. Es bleibt nur im Speicher dieser Seite und ist nach dem Schließen weg.
const $ = (id) => document.getElementById(id);
const REFRESH = 10000;
const GAP = 30 * 60000; // nach so langer Pause beginnt ein neuer Besuch
const ABOUT = /^(Gerät|Ort): /; // steht über dem Besuch statt in der Liste

const events = new Map(); // id -> Eintrag
const shots = new Map(); // id -> Schnappschuss
let songs = [];
let password = '';

async function ask(extra) {
  const shotsAfter = shots.size ? Math.max(...shots.keys()) : 0; // nur neue Schnappschüsse holen, nicht alle Bilder bei jedem Abruf
  const response = await fetch('../api/admin', { method: 'POST', body: JSON.stringify({ password, shotsAfter, ...extra }) }).catch(() => { throw new Error('Kein Netz.'); });
  const data = response.headers.get('content-type')?.includes('json') ? await response.json() : { error: 'Das LOG gibt es nur auf der Seite mit Server.' };
  if (!response.ok) throw new Error(response.status === 429 ? 'Zu viele falsche Versuche. In einer Stunde geht es wieder.' : data.error);
  for (const event of data.events) events.set(event.id, event);
  for (const shot of data.shots ?? []) shots.set(shot.id, shot);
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

/** Trennt den Kopf eines Besuchs von seiner Liste. Passt die Suche zum Kopf, bleibt der ganze Besuch stehen. */
function sorted(visit, wanted) {
  const [type, ...rest] = visit.device.split(', ');
  const about = ['Gerät', 'Ort'].map((kind) => visit.events.find(({ what }) => what.startsWith(`${kind}: `))?.what).filter(Boolean);
  const head = [`${type}${visit.name ? ` von ${visit.name}` : ''}`, `${rest.join(', ')} · IP ${visit.ip}`, ...about.reverse()];
  const all = visit.events.filter(({ what }) => !ABOUT.test(what));
  return { at: visit.at, head, list: head.join(' ').toLowerCase().includes(wanted) ? all : all.filter(({ what }) => what.toLowerCase().includes(wanted)) };
}

function render() {
  const wanted = $('filter').value.trim().toLowerCase();
  const found = visits([...events.values()].sort((a, b) => b.at - a.at || b.id - a.id)).map((v) => sorted(v, wanted)).filter(({ list }) => list.length);
  $('visits').replaceChildren(...found.map(({ at: start, head: [title, ...about], list }) => make('article', '',
    make('b', title), ...about.map((text) => make('small', text)), make('small', day(start)),
    make('ul', '', ...list.map(({ at, what }) => make('li', '', make('time', clock(at)), make('span', what)))))));
  if (!found.length) $('visits').append(make('p', 'Noch nichts da.'));
  const seenShots = [...shots.values()].sort((a, b) => b.id - a.id)
    .filter((s) => !wanted || `${s.name} ${s.device} ${s.ip}`.toLowerCase().includes(wanted));
  $('shots').replaceChildren(...seenShots.map((s) => {
    const img = make('img');
    img.src = s.img;
    img.alt = s.name ? `Schnappschuss von ${s.name}` : 'Schnappschuss';
    img.loading = 'lazy';
    return make('figure', '', img, make('figcaption', `${s.name || 'Ohne Namen'} · ${day(s.at)}, ${clock(s.at)}`));
  }));
  if (!seenShots.length) $('shots').append(make('p', shots.size ? 'Nichts passt zur Suche.' : 'Noch keine.'));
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
