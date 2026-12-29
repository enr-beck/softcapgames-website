// The cap in the hero and the fixed bar are one controller and share the selected game. All texts and links come from the page.
const $ = (selector) => document.querySelector(selector);
const games = [...document.querySelectorAll('.game')];
const links = [...document.querySelectorAll('.dock li a')];
const [header, screen, dock] = [$('.top'), $('.screen'), $('.dock')];
let current = 0;
let docked = false;
// While the page scrolls to a game, the ones it passes are not selected
let locked = 0;

function select(index) {
  current = (index + games.length) % games.length;
  const game = games[current];
  const play = game.querySelector('.button');
  const image = game.querySelector('img');
  if (screen.querySelector('img').src !== image.src) screen.querySelector('img').src = image.src;
  screen.querySelector('strong').textContent = game.dataset.short;
  screen.querySelector('span').textContent = game.querySelector('.facts li').textContent;
  screen.querySelector('.button').textContent = play.textContent;
  screen.querySelector('.more').hash = game.id;
  for (const link of [screen.querySelector('.button'), $('.dock .play')]) link.href = play.href;
  $('.now b').textContent = game.dataset.short;
  $('.now span').textContent = `${current + 1}/${games.length}`;
  links.forEach((link, i) => (i === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
  const list = $('.dock ul');
  list.scrollLeft = links[current].offsetLeft - list.offsetLeft - (list.clientWidth - links[current].offsetWidth) / 2;
}

function openList(open) {
  dock.classList.toggle('open', open);
  $('.now').setAttribute('aria-expanded', open);
}

function scrollTo(element) {
  locked = performance.now() + 1000;
  openList(false);
  element.scrollIntoView();
}

function step(by) {
  if (!docked) return select(current + by);
  const next = current + by;
  if (next < 0) return scrollTo(header);
  if (next >= games.length) return scrollTo($('#about'));
  select(next);
  scrollTo(games[next]);
}

const actions = {
  previous: () => step(-1),
  next: () => step(1),
  play: () => screen.querySelector('.button').click(),
  random: () => select(current + 1 + Math.floor(Math.random() * (games.length - 1))),
  first: () => select(0),
  wink: () => $('.wink').animate([{ transform: 'none' }, { transform: 'scaleY(.12)', offset: 0.2 }, { transform: 'scaleY(.12)', offset: 0.75 }, { transform: 'none' }], 500),
  top: () => scrollTo(header),
  list: () => openList(!dock.classList.contains('open')),
};

for (const control of document.querySelectorAll('[data-action]')) {
  const run = (event) => {
    event.preventDefault();
    actions[control.dataset.action]();
  };
  control.addEventListener('click', run);
  if (control.localName === 'a') {
    control.setAttribute('role', 'button');
    control.addEventListener('keydown', (event) => event.key === ' ' && run(event));
  }
}
links.forEach((link, i) =>
  link.addEventListener('click', () => {
    select(i);
    locked = performance.now() + 1000;
    openList(false);
  }),
);
document.addEventListener('click', (event) => dock.contains(event.target) || openList(false));
document.addEventListener('keydown', (event) => event.key === 'Escape' && openList(false));

function update() {
  docked = header.getBoundingClientRect().bottom <= 60;
  dock.classList.toggle('shown', docked);
  dock.inert = !docked;
  if (!docked) return openList(false);
  if (performance.now() < locked) return;
  const middle = innerHeight / 2;
  const index = games.findLastIndex((game) => game.getBoundingClientRect().top <= middle);
  if (index >= 0 && index !== current) select(index);
}
addEventListener('scroll', update, { passive: true });
addEventListener('scrollend', () => {
  locked = 0;
  update();
});
addEventListener('resize', update);
update();
