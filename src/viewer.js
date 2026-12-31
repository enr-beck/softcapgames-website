// Shows the pictures of a page of a game in large. All texts and pictures come from the page.
const links = [...document.querySelectorAll('.zoom')];
const viewer = document.querySelector('.viewer');
const $ = (selector) => viewer.querySelector(selector);
const image = $('img');
let current = 0;

function show(index) {
  current = (index + links.length) % links.length;
  const link = links[current];
  const small = link.querySelector('img');
  const text = link.parentElement.querySelector('figcaption');
  const caption = text?.dataset.caption ?? text?.textContent ?? '';
  // Without this, the previous picture stays until the next one has loaded
  image.removeAttribute('src');
  for (const name of ['width', 'height', 'alt']) image.setAttribute(name, small.getAttribute(name));
  image.src = link.href;
  $('p').textContent = caption;
  $('.position').textContent = `${current + 1}/${links.length}`;
}

links.forEach((link, i) =>
  link.addEventListener('click', (event) => {
    // A new tab or window still gets the picture itself
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(i);
    viewer.showModal();
  }),
);
for (const [name, by] of [['.previous', -1], ['.next', 1]]) {
  $(name).hidden = links.length < 2;
  $(name).addEventListener('click', () => show(current + by));
}
$('.close').addEventListener('click', () => viewer.close());
// Next to the picture
viewer.addEventListener('click', (event) => event.target.closest('button, img, p') || viewer.close());
viewer.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (by) show(current + by);
});

// Swiping, but not while the picture is enlarged with two fingers
let start = null;
viewer.addEventListener('touchstart', ({ touches }) => (start = touches.length === 1 && (visualViewport?.scale ?? 1) < 1.05 ? touches[0] : null), { passive: true });
viewer.addEventListener('touchend', ({ changedTouches: [end] }) => {
  if (!start) return;
  const [x, y] = [end.clientX - start.clientX, end.clientY - start.clientY];
  start = null;
  if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) show(current - Math.sign(x));
});
