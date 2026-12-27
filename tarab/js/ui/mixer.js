// Studio: Spuren mischen, Song anhören, als Audiodatei teilen oder mit einer Vorlage beginnen.
import { TEMPLATES, buildTemplate } from '../templates.js';
import { $ } from './dom.js';

export function initMixer(app) {
  const { studio, engine, beat, clock, toast } = app;
  const list = $('song-tracks');
  let removedAt = 0;
  let file = null;
  let link = null;

  // Kleine Übersicht, wann in der Spur gespielt wird
  function sketch(canvas, track) {
    const scale = devicePixelRatio || 1;
    const width = canvas.width = canvas.clientWidth * scale;
    const height = canvas.height = canvas.clientHeight * scale;
    if (!width) return;
    const g = canvas.getContext('2d');
    g.fillStyle = '#eda43a';
    for (const event of track.events) {
      if (event.type === 'voice') { sketchVoice(g, event, width / studio.length, height); continue; }
      const x = event.t / studio.length * width;
      const w = Math.max(2 * scale, (event.dur || .06) / studio.length * width);
      const y = event.type === 'note' ? height * (1 - Math.min(1, Math.max(0, (event.midi - 36) / 60))) * .8 : height * .3;
      g.fillRect(x, y, w, height * .2);
    }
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
    for (const track of studio.tracks) {
      const row = document.createElement('li');
      row.dataset.id = track.id;
      row.classList.toggle('muted', track.muted);
      row.innerHTML = `<b></b><button data-act="mute" aria-pressed="${track.muted}">${track.muted ? 'Aus' : 'An'}</button><button data-act="remove" >Löschen</button><canvas aria-hidden="true"></canvas><input type="range" min="0" max="1.5" step="0.05" value="${track.volume}">`;
      row.querySelector('b').textContent = track.name;
      row.querySelector('[data-act=mute]').setAttribute('aria-label', `${track.name} stummschalten`);
      row.querySelector('[data-act=remove]').setAttribute('aria-label', `${track.name} löschen`);
      row.querySelector('input').setAttribute('aria-label', `Lautstärke ${track.name}`);
      list.append(row);
      sketch(row.querySelector('canvas'), track);
    }
    const empty = !studio.tracks.length;
    $('song-empty').hidden = !empty;
    $('song-clear').hidden = $('song-link').hidden = empty;
    $('song-play').disabled = $('song-export').disabled = empty;
    $('song-play').parentElement.classList.toggle('playing', studio.playing);
    $('song-play').setAttribute('aria-label', studio.playing ? 'Anhalten' : 'Song abspielen');
    if (!studio.playing && !studio.recording) progress(0);
  }

  function progress(seconds) {
    const total = studio.length;
    $('song-time').textContent = `${clock(seconds)} / ${clock(total)}`;
    $('song-pos').style.transform = `scaleX(${total ? Math.min(1, seconds / total) : 0})`;
  }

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
    }
    if (player.tracks === tracks && !player.playing && !player.recording) player.play();
  }

  async function exportSong() {
    if (studio.tracks.every((track) => track.muted)) { toast('Alle Spuren sind aus. Schalte mindestens eine an.'); return; }
    studio.stop(); // Mischen braucht die ganze Rechenleistung, laufende Wiedergabe würde stottern
    const busy = $('busy');
    for (const id of ['busy-share', 'busy-save', 'busy-close']) $(id).hidden = true;
    $('busy-text').textContent = 'Dein Song wird gemischt …';
    $('busy-bar').value = 0;
    busy.showModal();
    try {
      const blob = await studio.exportWav((share) => { $('busy-bar').value = share; });
      file = new File([blob], 'mein-tarab-song.wav', { type: 'audio/wav' });
      if (link) URL.revokeObjectURL(link);
      link = URL.createObjectURL(file);
      Object.assign($('busy-save'), { href: link, download: file.name, hidden: false });
      $('busy-share').hidden = !navigator.canShare?.({ files: [file] });
      $('busy-text').textContent = 'Fertig! Dein Song ist gemischt.';
      $('busy-bar').value = 1;
    } catch (error) {
      console.error('Export fehlgeschlagen:', error);
      $('busy-text').textContent = 'Das Mischen hat nicht geklappt. Schließ andere Apps und versuch es nochmal.';
    }
    $('busy-close').hidden = false;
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
  $('busy-close').addEventListener('click', () => $('busy').close());
  $('busy').addEventListener('cancel', (e) => { if ($('busy-close').hidden) e.preventDefault(); }); // Zurück-Taste schließt erst, wenn der Song fertig ist
  studio.addEventListener('change', () => { if (!$('mixer').hidden) render(); });

  progress(0);
  return { show() { studio.measure(); render(); }, progress, open, playWhenLoaded };
}
