// The cap in the hero and the fixed bar are one controller and share the selected game. All texts and links come from the page.
const $ = (selector) => document.querySelector(selector);
const games = [...document.querySelectorAll('.tile')];
const bands = [...document.querySelectorAll('.game')];
const overview = $('.overview');
const links = [...document.querySelectorAll('.dock li a')];
const [header, screen, dock] = [$('.top'), $('.screen'), $('.dock')];
let current = 0;
let docked = false;
// While the page scrolls to a game, the ones it passes are not selected
let locked = 0;

function select(index) {
  current = (index + games.length) % games.length;
  const game = games[current];
  const { short, kind, url, actionText, more } = game.dataset;
  // The picture of the tile, with the same part of it
  const [picture, shown] = [game.querySelector('.thumb img'), screen.querySelector('.thumb img')];
  screen.querySelector('.preview').dataset.game = game.id;
  shown.parentElement.className = picture.closest('.crop') ? 'crop' : '';
  if (shown.getAttribute('src') !== picture.getAttribute('src')) shown.src = picture.getAttribute('src');
  screen.querySelector('strong').textContent = short;
  screen.querySelector('span').textContent = kind;
  screen.querySelector('.button').textContent = actionText;
  screen.querySelector('.more').href = more;
  for (const link of [screen.querySelector('.button'), $('.dock .play')]) link.href = url;
  $('.now b').textContent = short;
  links.forEach((link, i) => (i === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
  games.forEach((tile, i) => tile.classList.toggle('selected', docked && i === current));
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

// On the cap, the games with a large band come first
const featured = bands.map((band) => document.getElementById(band.dataset.game));
const order = [...featured, ...games.filter((game) => !featured.includes(game))];

// The fixed bar goes down the page: first the large bands, then the tiles
function step(by) {
  if (!docked) return select(games.indexOf(order.at((order.indexOf(games[current]) + by) % order.length)));
  const shown = games.filter((game) => !game.hidden);
  const stops = [...bands, ...shown];
  const { id } = games[current];
  const band = overview.getBoundingClientRect().top > innerHeight / 2 ? bands.findIndex((one) => one.dataset.game === id) : -1;
  const next = (band < 0 ? bands.length + shown.indexOf(games[current]) : band) + by;
  if (next < 0) return scrollTo(header);
  if (next >= stops.length) return scrollTo($('#about'));
  select(games.findIndex((game) => game.id === stops[next].dataset.game));
  scrollTo(stops[next]);
}

// Shows only the games for playing alone or together. The cap keeps all games.
const filters = [...document.querySelectorAll('[data-filter]')];
function filter(value) {
  for (const button of filters) button.setAttribute('aria-pressed', button.dataset.filter === value);
  for (const game of games) game.hidden = value !== '' && !game.dataset.players.split(' ').includes(value);
  const shown = games.filter((game) => !game.hidden);
  $('.count').textContent = $('.count').dataset.text.replace('{count}', shown.length);
  if (docked && games[current].hidden) select(games.indexOf(shown[0]));
}
for (const button of filters) button.addEventListener('click', () => filter(button.dataset.filter));

// Tiles or a list with more about each game. The address keeps the choice for the way back from a game, nothing is stored.
const views = [...document.querySelectorAll('[data-view]')];
function view(value) {
  for (const button of views) button.setAttribute('aria-pressed', button.dataset.view === value);
  $('.tiles').classList.toggle('list', value === 'list');
}
for (const button of views)
  button.addEventListener('click', () => {
    const address = new URL(location);
    if (button.dataset.view) address.searchParams.set('view', button.dataset.view);
    else address.searchParams.delete('view');
    history.replaceState(history.state, '', address);
    view(button.dataset.view);
  });
view(new URLSearchParams(location.search).get('view') === 'list' ? 'list' : '');
for (const group of document.querySelectorAll('.switch')) group.hidden = false;

const actions = {
  previous: () => step(-1),
  next: () => step(1),
  play: () => screen.querySelector('.button').click(),
  random: () => select(current + 1 + Math.floor(Math.random() * (games.length - 1))),
  first: () => select(games.indexOf(order[0])),
  wink: () => $('.wink').animate([{ transform: 'none' }, { transform: 'scaleY(.12)', offset: 0.2 }, { transform: 'scaleY(.12)', offset: 0.75 }, { transform: 'none' }], 500),
  top: () => scrollTo(header),
  list: () => openList(!dock.classList.contains('open')),
};

// The code that every controller knows, on the cap or on the keyboard. Each time it brings the next level of src/secret.js.
const CODE = 'up up down down left right left right b a';
let pressed = [];

function press(name) {
  const target = $(name.length === 1 ? `[data-press="${name}"] .key` : '.cross');
  const [x, y] = { up: [0, -3], down: [0, 3], left: [-3, 0], right: [3, 0] }[name] ?? [0, 0];
  target.animate([{ transform: name.length === 1 ? 'scale(.75)' : `translate(${x}px, ${y}px)` }, { transform: 'none' }], 180);
  dispatchEvent(new Event('controller-press'));
  pressed = [...pressed, name].slice(-10);
  if (pressed.join(' ') !== CODE) return false;
  pressed = [];
  import('./secret.js').then((secret) => secret.next());
  return true;
}
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const name = event.key.replace('Arrow', '').toLowerCase();
  if (CODE.split(' ').includes(name)) press(name);
});

for (const control of document.querySelectorAll('[data-action]')) {
  const run = (event) => {
    event.preventDefault();
    // The last button of the code does not start a game as well
    if (control.dataset.press && press(control.dataset.press)) return;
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
    if (games[i].hidden) filter('');
    select(i);
    locked = performance.now() + 1000;
    openList(false);
  }),
);
document.addEventListener('click', (event) => dock.contains(event.target) || openList(false));
document.addEventListener('keydown', (event) => event.key === 'Escape' && openList(false));

function update() {
  const before = docked;
  docked = header.getBoundingClientRect().bottom <= 60;
  if (docked !== before) select(current);
  dock.classList.toggle('shown', docked);
  dock.inert = !docked;
  if (!docked) return openList(false);
  if (performance.now() < locked) return;
  // Next to each other, the tiles have no order while scrolling, so there the selected game stays
  const middle = innerHeight / 2;
  if (overview.getBoundingClientRect().top <= middle) return;
  const band = bands.findLast((one) => one.getBoundingClientRect().top <= middle);
  const index = games.findIndex((game) => game.id === band?.dataset.game);
  if (index >= 0 && index !== current) select(index);
}
addEventListener('scroll', update, { passive: true });
addEventListener('scrollend', () => {
  locked = 0;
  update();
});
addEventListener('resize', update);
select(games.indexOf(order[0]));
update();
