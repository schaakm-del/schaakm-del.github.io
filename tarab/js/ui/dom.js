// Gemeinsame Helfer der Oberfläche.
export const $ = (id) => document.getElementById(id);

/** Auswahlleiste: eine Option aus mehreren, seitlich wischbar. */
export function chips(root, items, selected, onPick) {
  root.innerHTML = items.map((item) => `<button role="radio" data-id="${item.id}">${item.name} <span lang="ar">${item.ar}</span></button>`).join('');
  const select = (id, scroll = true) => {
    for (const button of root.children) {
      const on = button.dataset.id === id;
      button.setAttribute('aria-checked', on);
      if (on && scroll) root.scrollTo({ left: button.offsetLeft - root.clientWidth / 2 + button.offsetWidth / 2, behavior: 'smooth' });
    }
  };
  root.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    select(button.dataset.id);
    onPick(button.dataset.id);
  });
  select(selected, false);
  return select;
}
