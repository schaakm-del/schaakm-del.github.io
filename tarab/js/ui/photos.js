// Fotos der Freunde und die kurzen Filme dazu: wer dabei ist, wer als Nächstes dran ist und das Abspielen.
import { calm } from './motion.js';

/** call = Klang beim Antippen im Karussell. Bei film: false gibt es nur das Foto. */
export const FRIENDS = [
  { name: 'flitzer', alt: 'Ein Freund sitzt lachend in einem kleinen Rennwagen', call: 'jubel' },
  { name: 'maske', alt: 'Ein Freund mit schwarzer Maske und blonder Perücke', call: 'pfiff' },
  { name: 'clown', alt: 'Ein Freund mit roter Clownsnase am Fenster', call: 'ruf' },
  { name: 'terrasse', alt: 'Ein Freund sitzt nachts im roten Licht auf der Terrasse', call: 'zaghrouta' },
  { name: 'zelt', alt: 'Ein Freund erzählt etwas mit großen Augen', call: 'ruf' },
  { name: 'zwei', alt: 'Zwei Freunde, einer zeigt das Peace-Zeichen', call: 'pfiff' },
  { name: 'laden', alt: 'Ein Freund mit Schiebermütze und heller Jacke im Laden', call: 'wirbel' },
  { name: 'nase', alt: 'Ein Freund ganz nah vor der Kamera', call: 'ruf' },
  { name: 'tee', alt: 'Zwei Freunde in weißen Gewändern trinken Tee', call: 'zaghrouta' },
  { name: 'bar', alt: 'Ein Freund lächelt vor der Bar', call: 'jubel' },
  { name: 'kissen', alt: 'Ein Freund schläft tief im Kissen', call: 'neyRuf' },
  { name: 'imbiss', alt: 'Ein Freund mit Locken und Lederjacke', call: 'pfiff' },
  { name: 'kapuze', alt: 'Ein Freund im lila Kapuzenpulli', call: 'wirbel' },
  { name: 'sofa', alt: 'Ein Freund schläft auf dem Sofa', call: 'neyRuf' },
  { name: 'anruf', alt: 'Ein Freund grinst ganz nah in die Kamera', call: 'ruf' },
  { name: 'strasse', alt: 'Drei Freunde nachts auf der Straße', call: 'jubel', film: false },
  { name: 'fenster', alt: 'Ein Freund im schwarzen Pulli schaut ernst', call: 'pfiff' },
  { name: 'kippe', alt: 'Ein Freund schläft mit einer Zigarette im Mund', call: 'neyRuf' },
  { name: 'bett', alt: 'Ein Freund ist mit dem Handy in der Hand eingeschlafen', call: 'neyRuf' },
];
export const SLEEPERS = FRIENDS.filter(({ name }) => ['kissen', 'sofa', 'kippe', 'bett'].includes(name));

export const pictureOf = ({ name }) => `bilder/${name}.webp`;

let turn = Math.floor(Math.random() * FRIENDS.length);
/** Reihum der Nächste. Alle Fenster zählen gemeinsam weiter, damit man nicht zweimal denselben sieht. */
export const nextFriend = () => FRIENDS[turn++ % FRIENDS.length];

/** Legt fest, welcher Film über dem Foto läuft, oder mit undefined, dass keiner läuft. */
export function setFilm(photo, friend) {
  if (friend && friend.film !== false) photo.dataset.film = friend.name;
  else delete photo.dataset.film;
}

/** Über das Foto legt sich, sobald er läuft, sein Film. Ohne Film bleibt das Foto. */
export function playFilm(photo) {
  const { film } = photo.dataset;
  let video = photo.querySelector('video');
  if (video && !video.src.endsWith(`/${film}.mp4`)) { video.remove(); video = null; }
  if (!film || calm || navigator.connection?.saveData) return;
  if (!video) {
    video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, src: `bilder/${film}.mp4` });
    video.setAttribute('aria-hidden', 'true');
    video.addEventListener('playing', () => video.classList.add('on'));
    photo.append(video);
  }
  video.play().catch(() => { /* Stromsparmodus: das Foto bleibt stehen */ });
}
