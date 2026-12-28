// Studio: Spuren mischen, Song anhören, als Audiodatei teilen oder mit einer Vorlage beginnen.
import { TEMPLATES, buildTemplate } from '../templates.js';
import { openBusy } from './busy.js';
import { $, arrows, scrub } from './dom.js';
import { calm } from './motion.js';

const YARN = ['#f6c063', '#f0a9c4', '#b9c8f2', '#fdf1dc', '#8fd6c4', '#f09a92']; // eine Farbe je Spur
const FEWEST = 8; // Zeilen im Notenbild einer Spur

export function initMixer(app) {
  const { studio, engine, beat, clock, toast } = app;
  const list = $('song-tracks');
  let removedAt = 0;
  let file = null;
  let link = null;

  let lanes = []; // je Spur: { track, spool, passed, head, starts, next }
  let sliding = false; // der Finger zieht gerade an einer Spur
  let shown = 0; // gezeigte Songsekunde

  // Notenbild der Spur: hohe Töne oben, bei Trommeln eine Zeile je Klang
  function sketch(canvas, track, color) {
    const scale = Math.min(2, devicePixelRatio || 1);
    const width = canvas.width = canvas.clientWidth * scale;
    const height = canvas.height = canvas.clientHeight * scale;
    if (!width) return;
    const g = canvas.getContext('2d');
    g.fillStyle = color;
    const perSecond = width / studio.length;
    const pitches = track.events.filter((e) => e.type === 'note').map((e) => e.midi);
    const top = Math.max(...pitches);
    const used = top - Math.min(...pitches) + 1; // Halbtöne
    const span = Math.max(FEWEST, used); // auch wenige Töne werden keine Klötze
    const sounds = [...new Set(track.events.map((e) => e.id))].reverse();
    for (const event of track.events) {
      if (event.type === 'voice') { sketchVoice(g, event, perSecond, height); continue; }
      const [row, rows] = event.type === 'note' ? [top - event.midi + (span - used) / 2, span] : [sounds.indexOf(event.id), sounds.length];
      const thick = Math.min(height / 4, Math.max(3 * scale, height / rows * .9));
      const y = rows > 1 ? row / (rows - 1) * (height - thick) : (height - thick) / 2;
      g.globalAlpha = Math.min(1, .5 + .5 * (event.vel ?? 1));
      g.fillRect(event.t * perSecond, y, Math.max(1.5 * scale, (event.dur || .06) * perSecond - 1), thick);
    }
    g.globalAlpha = 1;
  }

  // Gesang: Lautstärkeverlauf, eine Ziffer je Abschnitt der Aufnahme
  function sketchVoice(g, { t, skip, length, shape = '' }, perSecond, height) {
    const step = length / shape.length * perSecond;
    for (let i = 0; i < shape.length; i++) {
      const bar = Math.max(.06, shape[i] / 9) * height;
      const x = (t - skip) * perSecond + i * step;
      if (x + step > t * perSecond) g.fillRect(x, (height - bar) / 2, Math.max(1, step * .7), bar);
    }
  }

  function render() {
    list.innerHTML = '';
    lanes = [];
    sliding = false; // was der Finger hielt, gibt es nicht mehr
    for (const track of studio.tracks) {
      const row = document.createElement('li');
      row.dataset.id = track.id;
      row.classList.toggle('muted', track.muted);
      const color = YARN[(track.id - 1) % YARN.length];
      row.style.setProperty('--yarn', color);
      row.innerHTML = `<i class="spool" aria-hidden="true"></i><b></b><button data-act="mute" aria-pressed="${track.muted}">${track.muted ? 'Aus' : 'An'}</button><button data-act="remove" >Löschen</button><div class="lane" aria-hidden="true"><canvas></canvas><i></i><i></i></div><input type="range" min="0" max="1.5" step="0.05" value="${track.volume}">`;
      row.querySelector('b').textContent = track.name;
      row.querySelector('[data-act=mute]').setAttribute('aria-label', `${track.name} stummschalten`);
      row.querySelector('[data-act=remove]').setAttribute('aria-label', `${track.name} löschen`);
      row.querySelector('input').setAttribute('aria-label', `Lautstärke ${track.name}`);
      list.append(row);
      sketch(row.querySelector('canvas'), track, color);
      const lane = row.querySelector('.lane');
      const [passed, head] = lane.querySelectorAll('i');
      scrub(lane, jump);
      lanes.push({ track, spool: row.querySelector('.spool'), passed, head, next: 0, starts: track.events.map((e) => e.t).sort((a, b) => a - b) });
    }
    const empty = !studio.tracks.length;
    $('song-empty').hidden = !empty;
    $('song-clear').hidden = $('song-link').hidden = $('song-hint').hidden = empty;
    $('song-play').disabled = $('song-export').disabled = empty;
    $('song-play').parentElement.classList.toggle('playing', studio.playing);
    $('song-play').setAttribute('aria-label', studio.playing ? 'Anhalten' : 'Song abspielen');
    if (!studio.playing && !studio.recording) progress(0);
  }

  /** Laufende Songzeit; solange der Finger zieht, zählt nur er. */
  function progress(seconds) {
    if (!sliding) place(seconds);
  }

  function place(seconds) {
    const total = studio.length;
    const share = total ? Math.min(1, seconds / total) : 0;
    const time = `${clock(seconds)} / ${clock(total)}`;
    if ($('song-time').textContent !== time) {
      $('song-time').textContent = time;
      $('song-seek').setAttribute('aria-valuenow', Math.round(share * 100));
      $('song-seek').setAttribute('aria-valuetext', time);
    }
    $('song-pos').style.transform = `scaleX(${share})`;
    for (const lane of lanes) {
      lane.passed.style.transform = `scaleX(${share})`;
      lane.head.style.transform = `translateX(${share * 100}%)`;
      blink(lane, seconds);
    }
    shown = seconds;
  }

  // Das Garn neben dem Namen hüpft bei jedem Ton der Spur
  function blink(lane, seconds) {
    if (seconds < shown) lane.next = 0;
    const before = lane.next;
    while (lane.starts[lane.next] <= seconds) lane.next += 1;
    if (calm || sliding || !studio.playing || lane.track.muted || lane.next === before || seconds - lane.starts[lane.next - 1] > .1) return;
    lane.spool.animate({ transform: ['scale(1.7) rotate(45deg)', 'none'], filter: ['brightness(1.5)', 'none'] }, { duration: 220, easing: 'ease-out' });
  }

  // Antippen oder Ziehen springt an die Stelle und spielt dort weiter
  const jump = {
    drag(share) { sliding = true; place(share * studio.length); },
    drop(share) {
      sliding = false;
      if (studio.recording) return; // sonst wäre die Aufnahme zu Ende
      const { length } = studio;
      if (length) studio.play(Math.min(share * length, length - .1));
    },
    cancel() { sliding = false; progress(studio.position()); },
  };

  /** Öffnet eine Vorlage oder einen geschickten Song, stellt Tonleiter und Beat darauf ein und spielt ihn an. */
  function open({ tracks, maqam = app.maqam, rhythm }) {
    studio.open(tracks);
    app.maqam = maqam;
    if (rhythm) beat.setRhythm(rhythm.id);
    const grid = tracks.find((t) => t.grid)?.grid;
    if (grid) beat.setBpm(grid.bpm);
    if (!studio.saved) toast('Der Speicher ist voll oder gesperrt. Der Song bleibt nur bis zum Schließen.');
    playWhenLoaded(studio);
  }

  /** Spielt ab, sobald alle Klänge dafür da sind. player = Studio, dessen Song inzwischen nicht gewechselt hat. */
  async function playWhenLoaded(player, say = toast) {
    const { tracks } = player;
    const loading = engine.prefer(tracks.flatMap((track) => track.events));
    if (loading) {
      say('Ein paar Klänge laden noch, gleich geht’s los.');
      await loading.catch(() => { /* gemeldet beim Laden; was da ist, erklingt */ });
      if (document.hidden || location.hash !== '#mixer') return; // inzwischen woanders: nicht in eine Übung oder Aufnahme platzen
    }
    if (player.tracks === tracks && !player.playing && !player.recording) player.play();
  }

  async function exportSong() {
    if (studio.tracks.every((track) => track.muted)) { toast('Alle Spuren sind aus. Schalte mindestens eine an.'); return; }
    studio.stop(); // Mischen braucht die ganze Rechenleistung, laufende Wiedergabe würde stottern
    const { signal, progress: onProgress } = openBusy('Dein Song wird gemischt …');
    try {
      const blob = await studio.exportWav(onProgress, signal);
      file = new File([blob], 'mein-tarab-song.wav', { type: 'audio/wav' });
      if (link) URL.revokeObjectURL(link);
      link = URL.createObjectURL(file);
      Object.assign($('busy-save'), { href: link, download: file.name, hidden: false });
      $('busy-share').hidden = !navigator.canShare?.({ files: [file] });
      $('busy-text').textContent = 'Fertig! Dein Song ist gemischt.';
      $('busy-bar').value = 1;
    } catch (error) {
      if (signal.aborted) return;
      console.error('Export fehlgeschlagen:', error);
      $('busy-text').textContent = 'Das Mischen hat nicht geklappt. Schließ andere Apps und versuch es nochmal.';
    }
    $('busy-close').textContent = 'Schließen';
  }

  list.addEventListener('click', (e) => {
    const act = e.target.dataset.act;
    const id = +e.target.closest('li')?.dataset.id;
    if (act === 'mute') studio.toggleMute(id);
    // Nach dem Löschen rückt die nächste Spur nach oben; ein Doppeltipp darf sie nicht mitlöschen
    if (act === 'remove' && e.timeStamp - removedAt > 500) { removedAt = e.timeStamp; studio.remove(id); }
  });
  list.addEventListener('input', (e) => studio.setVolume(+e.target.closest('li').dataset.id, +e.target.value));
  $('song-templates').innerHTML = TEMPLATES.map(({ id, name, ar }) => `<button class="pad" data-id="${id}"><span lang="ar">${ar}</span>${name}</button>`).join('');
  $('song-templates').addEventListener('click', (e) => {
    const { id } = e.target.closest('button')?.dataset ?? {};
    if (id) open(buildTemplate(TEMPLATES.find((t) => t.id === id)));
  });
  $('song-play').addEventListener('click', () => (studio.playing ? studio.stop() : studio.play()));
  $('song-clear').addEventListener('click', () => { if (confirm('Alle Spuren löschen und neu anfangen?')) studio.clear(); });
  $('song-export').addEventListener('click', exportSong);
  $('busy-share').addEventListener('click', () => {
    navigator.share({ files: [file], title: 'Mein Tarab-Song' }).catch((error) => {
      if (error.name !== 'AbortError') toast('Teilen ging nicht. Speichere den Song und verschicke ihn von dort.');
    });
  });
  studio.addEventListener('change', () => { if (!$('mixer').hidden) render(); });

  scrub($('song-seek'), jump);
  arrows($('song-seek'), (step) => jump.drop(Math.min(1, Math.max(0, shown / studio.length + step))));

  progress(0);
  return { show() { studio.measure(); render(); }, progress, open, playWhenLoaded };
}
