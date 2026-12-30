// The three levels behind the code. Nothing is stored: after a reload it starts with the first one.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const texts = JSON.parse($('#secret').content.textContent);
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let level = 0;
let undo = [];

const style = document.createElement('link');
style.rel = 'stylesheet';
style.href = new URL('./secret.css', import.meta.url).href;
const styled = new Promise((resolve) => {
  style.onload = style.onerror = resolve;
});
document.head.append(style);

function add(parent, tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  undo.push(() => element.remove());
  return element;
}

function write(element, text) {
  const before = element.textContent;
  element.textContent = text;
  undo.push(() => (element.textContent = before));
}

function listen(target, type, listener, options) {
  target.addEventListener(type, listener, options);
  undo.push(() => target.removeEventListener(type, listener, options));
}

function stop() {
  for (const step of undo.reverse()) step();
  undo = [];
}

export async function next() {
  await styled;
  stop();
  level = (level % 3) + 1;
  const name = ['chaos', 'retro', 'night'][level - 1];
  root.classList.add(name);
  undo.push(() => root.classList.remove(name));
  const badge = add(document.body, 'div', 'badge');
  badge.setAttribute('role', 'status');
  add(badge, 'b', '', `Level ${level}/3`);
  add(badge, 'span', '', texts.levels[level - 1]);
  const button = add(badge, 'button', '', texts.stop);
  button.type = 'button';
  button.addEventListener('click', stop);
  listen(document, 'keydown', (event) => event.key === 'Escape' && stop());
  scrollTo({ top: 0 });
  [chaos, retro, night][level - 1]();
}

// Level 1: Kevin sits down everywhere, and the ministry has an opinion on every game
function chaos() {
  const kevin = (parent, className = 'kevin') => {
    const image = add(parent, 'img', className);
    image.src = new URL('./images/kevin.svg', import.meta.url).href;
    image.alt = '';
  };
  const { headline, titles, rejected, approved } = texts.chaos;
  write($('h1'), headline);
  kevin($('.hero'));
  kevin($('.hero'), 'kevin second');
  add($('.screen'), 'span', 'stamp', rejected);
  // The stamp comes down when the game comes into view
  const seen = new IntersectionObserver((entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('seen')), { threshold: 0.35 });
  undo.push(() => seen.disconnect());
  for (const tile of $$('.tile')) write(tile.querySelector('h3 a'), titles[tile.id]);
  // Only its own game passes the ministry
  const own = $('#ministry-of-everything .thumb');
  if (own) add(own, 'span', 'stamp approved', approved);
  for (const game of $$('.game')) {
    const picture = game.querySelector('.picture');
    write(game.querySelector('h2'), titles[game.dataset.game]);
    kevin(picture);
    if (game.dataset.game === 'not-next-to-kevin') ['second', 'third'].forEach((place) => kevin(picture, `kevin ${place}`));
    add(picture, 'span', 'stamp', rejected);
    seen.observe(picture);
    undo.push(() => picture.classList.remove('seen'));
  }
}

// Level 2: everything in large pixels, with the sounds that belong to them
function retro() {
  for (const image of $$('.game img, .tile img, .screen img, .logo img')) {
    const canvas = document.createElement('canvas');
    const wide = image.closest('.picture') ? 150 : image.closest('.thumb') ? 75 : image.closest('.screen') ? 56 : 106;
    const draw = () => {
      if (!image.naturalWidth) return;
      canvas.width = wide;
      canvas.height = Math.round((wide * image.naturalHeight) / image.naturalWidth);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      reduce(context);
    };
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', image.alt);
    image.loading = 'eager';
    image.after(canvas);
    listen(image, 'load', draw);
    undo.push(() => canvas.remove());
    draw();
  }

  const canvas = add($('.hero'), 'canvas', 'mascot pixels');
  canvas.width = 50;
  canvas.height = 52;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.scale(0.25, 0.25);
  context.translate(-20, -14);
  for (const shape of $$('svg.mascot .figure :is(path, circle, ellipse):not(.hand *, .arm, .arrow)')) {
    const of = (name) => Number(shape.getAttribute(name));
    const path = shape.localName === 'path' ? new Path2D(shape.getAttribute('d')) : new Path2D();
    if (shape.localName !== 'path') path.ellipse(of('cx'), of('cy'), of('rx') || of('r'), of('ry') || of('r'), 0, 0, 7);
    const [fill, stroke] = ['fill', 'stroke'].map((name) => shape.getAttribute(name));
    context.lineWidth = of('stroke-width');
    context.lineCap = context.lineJoin = 'round';
    if (fill && fill !== 'none') {
      context.fillStyle = fill;
      context.fill(path);
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.stroke(path);
    }
  }
  reduce(context, true);

  let audio;
  try {
    audio = new AudioContext();
    undo.push(() => audio.close());
  } catch {
    return;
  }
  const beep = (pitch, at, length) => {
    const [tone, volume] = [audio.createOscillator(), audio.createGain()];
    tone.type = 'square';
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.04, audio.currentTime + at);
    volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + length);
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + at);
    tone.stop(audio.currentTime + at + length);
  };
  [262, 330, 392, 523, 392, 523].forEach((pitch, i) => beep(pitch, i * 0.09, i === 5 ? 0.35 : 0.09));
  listen(window, 'controller-press', () => beep(440, 0, 0.07));
}

// Few colours and no soft edges, as on an old console
function reduce(context, hard = false) {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    if (hard) data[i + 3] = data[i + 3] > 127 ? 255 : 0;
    else for (let j = 0; j < 3; j++) data[i + j] = Math.round(data[i + j] / 36.4) * 36.4;
  }
  context.putImageData(image, 0, 0);
}

// Level 3: closing time, also for the mascot
function night() {
  const { headline, text, hint } = texts.night;
  write($('h1'), headline);
  write($('.hero-text > p'), text);
  write($('.hint'), hint);
  const [hero, logo] = [$('.hero'), $('header .logo img')];
  const before = logo.src;
  logo.src = $('.foot .logo img').src;
  undo.push(() => (logo.src = before));
  add(hero, 'i', 'moon').setAttribute('aria-hidden', 'true');
  const snore = add(hero, 'div', 'snore');
  snore.setAttribute('aria-hidden', 'true');
  for (const letter of 'zzZ') add(snore, 'span', '', letter);
  // Not the click that has just finished the code
  const timer = setTimeout(() => listen(document, 'click', wake, true), 500);
  undo.push(() => clearTimeout(timer));
}

function wake() {
  stop();
  if (!calm.matches) $('.figure').animate([{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.03, 1.06)' }, { transform: 'none' }], 380);
}
