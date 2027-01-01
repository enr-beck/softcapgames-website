// Every page of a game plays a little with its game. All of it is decoration: it lies in a layer that takes no clicks and is not
// read out, it only moves after the pointer, a tap or the arrival on the page, and then comes to rest again. Whoever prefers
// less motion does not get it. A game without an entry in "effects" has none.
const detail = document.querySelector('.detail');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const random = (from, to) => from + Math.random() * (to - from);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const all = (selector) => [...detail.querySelectorAll(selector)];

// The canvas is two windows high and only moves along in steps, so what stands on the page does not tremble while scrolling.
// All positions are in pixels from the top left corner of .detail.
const layer = document.createElement('div');
layer.className = 'effects';
layer.setAttribute('aria-hidden', 'true');
const canvas = document.createElement('canvas');
layer.append(canvas);
const c = canvas.getContext('2d');
let [width, top, scale] = [0, 0, 1];

// The part of the page that is in the window
function view() {
  const box = detail.getBoundingClientRect();
  const start = Math.max(0, -box.top);
  return { left: 0, top: start, right: box.width, bottom: Math.max(start, Math.min(box.height, innerHeight - box.top)) };
}

const place = (element) => {
  const [box, outer] = [element.getBoundingClientRect(), detail.getBoundingClientRect()];
  return { x: box.left - outer.left, y: box.top - outer.top, width: box.width, height: box.height };
};

function at(x, y, draw, { size = 1, turn = 0, alpha = 1 } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size, size);
  c.globalAlpha = alpha;
  draw();
  c.restore();
}
const fill = (colour, path) => {
  c.fillStyle = colour;
  c.fill(path instanceof Path2D ? path : new Path2D(path));
};
const stroke = (colour, thickness, path) => {
  Object.assign(c, { strokeStyle: colour, lineWidth: thickness, lineCap: 'round', lineJoin: 'round' });
  c.stroke(path instanceof Path2D ? path : new Path2D(path));
};
const dot = (colour, x, y, radius) => {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  c.fill();
};
const box = (colour, x, y, w, h, radius = 0) => {
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
};
// From 0 to 1 and a little too far in between
const spring = (t) => (t >= 1 ? 1 : 1 - Math.cos(t * 7) * Math.exp(-5 * t));

// What lands on a text makes way for it again, on the ground it stays
const STAY = 5;
const fading = (thing) => (thing.ground ? 1 : clamp(STAY + 1 - thing.age, 0, 1));
const gone = (thing) => !thing.ground && thing.age > STAY + 1;
// How long who follows the pointer waits there before leaving, in seconds
const PATIENCE = 3;
const leaving = (idle) => clamp(PATIENCE + 1 - idle, 0, 1);

// Each effect: move(point) for the mouse, tap(point) for a click or tap next to links, arrive() once at the beginning, scroll(),
// and draw(seconds, now). With "early", it arrives at once, otherwise when an empty place comes into view,
// or the one that place() names. draw says if it has to go on: true, false or the milliseconds until then.
const effects = {
  // Sticky notes and binders run after the pointer, which throws paper clips at them
  'cubicle-survivors'() {
    const COLOURS = ['#ffd94a', '#ffb0bd', '#a5d3f5'];
    let [target, until, spawn, shot] = [null, 0, 0, 0];
    let [foes, clips, scraps] = [[], [], []];
    const burst = (foe) => {
      for (let i = 0; i < 9; i++) scraps.push({ x: foe.x, y: foe.y, vx: random(-150, 150), vy: random(-190, 40), turn: random(0, TAU), colour: foe.colour, life: 1 });
    };
    const hunt = (point, seconds) => {
      target = point;
      until = performance.now() + seconds * 1000;
    };
    return {
      move: (point) => hunt(point, 1.5),
      tap: (point) => hunt(point, 4),
      arrive: ({ x, y }) => hunt({ x, y }, 3),
      draw(dt, now) {
        const { left, top: from, right, bottom } = view();
        spawn -= dt;
        if (now < until && spawn < 0 && foes.length < 9) {
          spawn = 0.32;
          const side = Math.floor(random(0, 3));
          const [x, y] = [[left - 20, random(from, bottom)], [right + 20, random(from, bottom)], [random(left, right), bottom + 20]][side];
          const binder = Math.random() < 0.25;
          foes.push({ x, y, binder, hits: binder ? 2 : 1, step: random(0, 9), speed: binder ? 90 : random(120, 170), colour: binder ? '#d8553f' : pick(COLOURS) });
        }
        shot -= dt;
        const near = foes.toSorted((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y))[0];
        if (near && shot < 0 && Math.hypot(near.x - target.x, near.y - target.y) < 230) {
          shot = 0.24;
          clips.push({ x: target.x, y: target.y, foe: near, turn: 0 });
        }
        for (const foe of foes) {
          const angle = Math.atan2(target.y - foe.y, target.x - foe.x);
          foe.x += Math.cos(angle) * foe.speed * dt;
          foe.y += Math.sin(angle) * foe.speed * dt;
          foe.step += dt * 14;
          const swing = Math.sin(foe.step) * 4;
          at(foe.x, foe.y, () => {
            stroke('#17201f', 3, `M-5 10L${-5 + swing} 18M5 10L${5 - swing} 18`);
            if (foe.binder) {
              box('#17201f', -13, -20, 26, 34, 4);
              box(foe.colour, -11, -18, 22, 30, 3);
              box('#fdf8ea', -7, 0, 14, 8, 1);
            } else {
              fill('#0004', 'M-11-9H15V15H-11z');
              fill(foe.colour, 'M-13-13H13V6L6 13H-13z');
              fill('#0003', 'M13 6H6V13z');
            }
            const eyes = foe.binder ? -8 : -2;
            for (const x of [-5, 5]) {
              dot('#fff', x, eyes, 3.6);
              dot('#17201f', x + Math.cos(angle) * 1.4, eyes + Math.sin(angle) * 1.4, 1.8);
            }
            stroke('#17201f', 2, `M-9 ${eyes - 6}L-2 ${eyes - 3}M9 ${eyes - 6}L2 ${eyes - 3}`);
          }, { turn: Math.sin(foe.step) * 0.12 });
        }
        for (const clip of clips) {
          const angle = Math.atan2(clip.foe.y - clip.y, clip.foe.x - clip.x);
          clip.x += Math.cos(angle) * 640 * dt;
          clip.y += Math.sin(angle) * 640 * dt;
          clip.turn += dt * 18;
          at(clip.x, clip.y, () => stroke('#fdf8ea', 2, 'M-6 3H5a3 3 0 0 0 0-6H-5a2 2 0 0 0 0 4H4'), { turn: clip.turn });
          if (Math.hypot(clip.foe.x - clip.x, clip.foe.y - clip.y) > 14) continue;
          clip.done = true;
          if (--clip.foe.hits === 0) burst(clip.foe);
        }
        foes = foes.filter(({ hits }) => hits > 0);
        clips = clips.filter(({ done, foe }) => !done && foe.hits > 0);
        for (const scrap of scraps) {
          scrap.life -= dt * 1.3;
          scrap.vy += 420 * dt;
          scrap.x += scrap.vx * dt;
          scrap.y += scrap.vy * dt;
          at(scrap.x, scrap.y, () => box(scrap.colour, -4, -3, 8, 6), { turn: scrap.turn + scrap.life * 6, alpha: Math.max(0, scrap.life) });
        }
        scraps = scraps.filter(({ life }) => life > 0);
        return now < until || foes.length + clips.length + scraps.length > 0;
      },
    };
  },

  // Whatever picture you look at, Kevin already sits next to it
  'not-next-to-kevin'() {
    const kevin = new Image();
    kevin.src = new URL('./images/kevin.svg', import.meta.url).href;
    kevin.alt = '';
    kevin.className = 'kevin';
    layer.append(kevin);
    const pictures = all('.zoom');
    // A phone has less room above the first picture
    const SIZE = innerWidth < 700 ? 58 : 84;
    kevin.width = kevin.height = SIZE;
    const HIDDEN = SIZE / 6;
    let [current, right, timer] = [null, true, 0];
    const show = (x, y) => {
      clearTimeout(timer);
      kevin.classList.remove('up');
      timer = setTimeout(() => {
        kevin.style.left = `${clamp(x, 0, view().right - SIZE)}px`;
        kevin.style.top = `${y - SIZE + HIDDEN}px`;
        kevin.classList.add('up');
      }, 220);
    };
    const beside = (picture) => {
      current = picture;
      const { x, y, width: wide } = place(picture);
      show(right ? x + wide - SIZE - 14 : x + 14, y);
    };
    // The picture closest to the middle of the window
    const middle = () => {
      const centre = innerHeight / 2;
      const seen = pictures.map((picture) => [picture, picture.getBoundingClientRect()]).filter(([, { top: from, bottom }]) => from > 60 && bottom > 0 && from < innerHeight * 0.75);
      return seen.toSorted(([, a], [, b]) => Math.abs(a.top - centre) - Math.abs(b.top - centre))[0]?.[0];
    };
    return {
      early: true,
      move({ x, y, target }) {
        const picture = target.closest('.zoom');
        if (picture && picture !== current) {
          right = Math.random() < 0.5;
          beside(picture);
        } else if (current && kevin.classList.contains('up')) {
          // Whoever comes too close to him sees him move to the other side
          const { x: left, y: from } = place(kevin);
          if (x > left - 6 && x < left + SIZE + 6 && y > from - 6 && y < from + SIZE - HIDDEN) {
            right = !right;
            beside(current);
          }
        }
      },
      tap() {
        right = !right;
        if (current ?? middle()) beside(current ?? middle());
      },
      arrive: () => beside(pictures[0]),
      // Without a mouse, it is the picture in the middle of the window
      scroll() {
        if (matchMedia('(hover: hover)').matches) return;
        const picture = middle();
        if (!picture || picture === current) return;
        right = !right;
        beside(picture);
      },
      draw: () => false,
    };
  },

  // Something grows where you tap or walk, and butterflies come to look at it
  'parzelle-17'() {
    let plants = [];
    const flies = [['#fffdf2', -40, -30], ['#f6b03c', 30, -54], ['#8fb8e8', 56, 8]].map(([colour, dx, dy], i) => ({ colour, dx, dy, i }));
    let [target, until, last] = [null, 0, null];
    const petals = (colour, count, radius, size) => {
      for (let i = 0; i < count; i++) dot(colour, Math.cos((i / count) * TAU) * radius, Math.sin((i / count) * TAU) * radius, size);
    };
    const KINDS = {
      daisy() {
        stroke('#7fb653', 2.5, 'M0 0Q2-8 0-15');
        c.translate(0, -18);
        petals('#fffdf2', 7, 5, 3);
        dot('#f7c948', 0, 0, 3.2);
      },
      sunflower() {
        stroke('#7fb653', 4, 'M0 0Q4-24 0-46');
        fill('#7fb653', 'M1-18Q16-34 20-20Q12-14 1-18zM1-26Q-14-40-18-28Q-10-20 1-26z');
        c.translate(0, -52);
        petals('#f7c948', 12, 11, 5);
        dot('#6b3f25', 0, 0, 9);
      },
      radish() {
        stroke('#fff3ea', 2, 'M0-2V6');
        fill('#8fd05a', 'M0-16C-3-30-14-36-18-32-18-24-10-16 0-16zM0-16C2-32 10-40 17-36 17-26 10-16 0-16z');
        dot('#e2455a', 0, -9, 10);
        dot('#ff8796', -3, -12, 3);
      },
      tulip() {
        stroke('#7fb653', 3, 'M0 0V-26');
        fill('#7fb653', 'M0-2Q-14-12-12-24Q-2-16 0-2z');
        fill('#e46fa0', 'M-9-40L-4-34 0-42 4-34 9-40V-30Q0-18-9-30z');
      },
      gnome() {
        fill('#2f6fb5', 'M-10 0Q-12-20 0-22 12-20 10 0z');
        dot('#f2c49b', 0, -24, 7);
        fill('#fffdf2', 'M-8-24Q0-20 8-24 7-10 0-8-7-10-8-24z');
        fill('#d8402f', 'M-9-26Q0-32 9-26L1-48z');
        dot('#e79b7c', 0, -24, 2.4);
      },
    };
    const grow = (x, y, kind, ground = true) => {
      plants.push({ x, y, kind, ground, age: 0, lean: random(-0.12, 0.12), size: random(0.9, 1.15) });
      if (plants.length > 70) plants.shift();
    };
    const visit = (point, seconds) => {
      const { left, top: from } = view();
      if (!target) for (const fly of flies) Object.assign(fly, { x: left - 40 - fly.i * 30, y: from + 120 + fly.i * 60 });
      target = point;
      until = performance.now() + seconds * 1000;
    };
    let taps = 0;
    return {
      move(point) {
        visit(point, 3);
        if (!point.ground || (last && Math.hypot(point.x - last.x, point.y - last.y) < 110)) return;
        last = point;
        grow(point.x + random(-14, 14), point.y + 24, 'daisy');
      },
      tap(point) {
        visit(point, 4);
        // Every seventh time, a gnome: allowed, but only one per week
        grow(point.x, point.y + 8, ++taps % 7 === 0 ? 'gnome' : pick(['sunflower', 'radish', 'tulip']), point.ground);
      },
      arrive({ x, y, ground }) {
        visit({ x, y: y - 30 }, 4);
        ['tulip', 'sunflower', 'radish', 'daisy'].forEach((kind, i) => setTimeout(() => (grow(x - 60 + i * 40, y + (i % 2) * 8, kind, ground), wake()), i * 180));
      },
      draw(dt, now) {
        let growing = false;
        for (const plant of plants.toSorted((a, b) => a.y - b.y)) {
          plant.age += dt;
          growing ||= plant.age < 1 || !plant.ground;
          at(plant.x, plant.y, KINDS[plant.kind], { size: plant.size * spring(plant.age) * fading(plant), turn: plant.lean });
        }
        plants = plants.filter((plant) => !gone(plant));
        const visiting = now < until;
        let flying = visiting;
        if (target)
          for (const fly of flies) {
            // Afterwards, they leave over the top of the window
            const [x, y] = visiting ? [target.x + fly.dx + Math.sin(now / 420 + fly.i * 2) * 26, target.y + fly.dy + Math.cos(now / 330 + fly.i) * 18] : [fly.x + 160, view().top - 200];
            const far = Math.hypot(x - fly.x, y - fly.y);
            const go = Math.min(1, (260 * dt) / Math.max(far, 1));
            const turn = clamp((x - fly.x) / 200, -0.6, 0.6);
            fly.x += (x - fly.x) * go;
            fly.y += (y - fly.y) * go;
            if (fly.y > view().top - 40) flying = true;
            const wing = 0.25 + Math.abs(Math.sin(now / 70 + fly.i)) * 0.75;
            at(fly.x, fly.y, () => {
              for (const side of [-1, 1]) {
                c.fillStyle = fly.colour;
                c.beginPath();
                c.ellipse(side * 6 * wing, -3, 6.5 * wing, 7, side * 0.5, 0, TAU);
                c.ellipse(side * 4.5 * wing, 5, 4.5 * wing, 5, 0, 0, TAU);
                c.fill();
              }
              stroke('#38220f', 2.2, 'M0-5V7');
            }, { turn });
          }
        if (!flying) target = null;
        return growing || flying;
      },
    };
  },

  // A stamp for everything, on top of the papers
  'ministry-of-everything'() {
    layer.classList.add('above');
    const words = detail.dataset.stamps.split('|');
    let marks = [];
    let count = 0;
    const STAY = 9;
    const handle = () => {
      fill('#a5642d', 'M-8-28H8L12 0H-12z');
      fill('#7d4619', 'M1-28H8L12 0H4z');
      dot('#241a2b', 0, -38, 15.5);
      dot('#c98645', 0, -38, 14);
      box('#241a2b', -34, -4, 68, 10, 3);
    };
    const stamp = ({ x, y }) => {
      const good = count % 2 === 0;
      marks.push({ x, y, age: 0, word: words[count++ % words.length], colour: good ? '#1f7a4d' : '#b3182b', turn: random(-0.22, 0.16) });
      marks = marks.slice(-12);
    };
    return {
      tap: stamp,
      arrive: stamp,
      draw(dt) {
        for (const mark of marks) {
          mark.age += dt;
          if (mark.age > 0.16) {
            at(mark.x, mark.y, () => {
              c.font = "700 22px 'Courier Prime', monospace";
              Object.assign(c, { textAlign: 'center', textBaseline: 'middle' });
              const w = c.measureText(mark.word).width + 26;
              for (const [grow, line] of [[0, 3], [-5, 1.2]]) {
                Object.assign(c, { strokeStyle: mark.colour, lineWidth: line });
                c.beginPath();
                c.roundRect(-w / 2 - grow, -20 - grow, w + 2 * grow, 40 + 2 * grow, 5);
                c.stroke();
              }
              c.fillStyle = mark.colour;
              c.fillText(mark.word, 0, 2);
            }, { turn: mark.turn, alpha: 0.85 * clamp(STAY - mark.age, 0, 1) });
          }
          // Down, a moment on the paper, and up again
          const lift = mark.age < 0.16 ? 1 - mark.age / 0.16 : clamp((mark.age - 0.3) / 0.25, 0, 1);
          if (mark.age < 0.55) at(mark.x, mark.y - lift * 70, handle, { size: 1.15, alpha: 1 - lift * lift });
        }
        marks = marks.filter(({ age }) => age < STAY);
        if (!marks.length) return false;
        const still = marks.every(({ age }) => age > 0.55 && age < STAY - 1);
        return still ? Math.max(50, (STAY - 1 - Math.max(...marks.map(({ age }) => age))) * 1000) : true;
      },
    };
  },

  // A small fleet follows the pointer, and jumps to where you tap
  'quadrant-reign'() {
    const SHIP = new Path2D('M14 0L-12-8-6-2H-16V2H-6L-12 8z');
    const PLACES = [[0, 0], [-34, -24], [-34, 24], [-68, -48], [-68, 48]];
    let ships = null;
    let [target, rings, jumps, idle] = [null, [], [], 0];
    const aim = ({ x, y }) => {
      idle = 0;
      const { left, bottom } = view();
      ships ??= PLACES.map(([dx, dy]) => ({ x: left - 60 + dx, y: bottom - 120 + dy, vx: 0, vy: 0, turn: -0.4 }));
      target = { x, y };
    };
    return {
      move: aim,
      arrive: aim,
      tap(point) {
        aim(point);
        rings.push({ ...target, age: 0 });
        ships.forEach((ship, i) => {
          const [x, y] = [point.x + PLACES[i][0], point.y + PLACES[i][1]];
          jumps.push({ from: [ship.x, ship.y], to: [x, y], age: -i * 0.05 });
          Object.assign(ship, { x, y, vx: 0, vy: 0, turn: Math.atan2(y - ship.y, x - ship.x) });
        });
      },
      draw(dt) {
        idle += dt;
        for (const jump of jumps) {
          jump.age += dt * 2.2;
          const [head, tail] = [clamp(jump.age * 2, 0, 1), clamp(jump.age * 2 - 0.6, 0, 1)];
          const on = (t) => jump.from.map((value, i) => value + (jump.to[i] - value) * t);
          c.globalAlpha = clamp(1.4 - jump.age, 0, 1);
          stroke('#bfeaff', 2.5, `M${on(tail)}L${on(head)}`);
          c.globalAlpha = 1;
        }
        jumps = jumps.filter(({ age }) => age < 1);
        for (const ring of rings) {
          ring.age += dt * 1.4;
          c.globalAlpha = clamp(1 - ring.age, 0, 1);
          for (const size of [70, 110]) {
            Object.assign(c, { strokeStyle: '#6fd3ff', lineWidth: 2 });
            c.beginPath();
            c.ellipse(ring.x, ring.y, size * Math.sqrt(ring.age), size * 0.45 * Math.sqrt(ring.age), 0, 0, TAU);
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        rings = rings.filter(({ age }) => age < 1);
        // Behind the first one, all others keep their place in its direction
        const [lead] = ships;
        ships.forEach((ship, i) => {
          const [dx, dy] = PLACES[i];
          const [cos, sin] = [Math.cos(lead.turn), Math.sin(lead.turn)];
          // The first one stops next to the pointer, not below it
          const [x, y] = i ? [lead.x + dx * cos - dy * sin, lead.y + dx * sin + dy * cos] : [target.x - 30, target.y + 26];
          const far = Math.hypot(x - ship.x, y - ship.y);
          const speed = Math.min(i ? 760 : 620, far * 3.2);
          const ease = Math.min(1, dt * 5);
          ship.vx += ((far ? (x - ship.x) / far : 0) * speed - ship.vx) * ease;
          ship.vy += ((far ? (y - ship.y) / far : 0) * speed - ship.vy) * ease;
          ship.x += ship.vx * dt;
          ship.y += ship.vy * dt;
          const fast = Math.hypot(ship.vx, ship.vy);
          const heading = fast > 40 ? Math.atan2(ship.vy, ship.vx) : lead.turn;
          ship.turn += Math.atan2(Math.sin(heading - ship.turn), Math.cos(heading - ship.turn)) * Math.min(1, dt * 7);
          at(ship.x, ship.y, () => {
            const trail = c.createLinearGradient(-16, 0, -20 - fast * 0.13, 0);
            trail.addColorStop(0, '#ffc46b');
            trail.addColorStop(1, '#ffc46b00');
            stroke(trail, 3, `M-17 0H${-20 - fast * 0.13}`);
            fill('#0a1122', SHIP);
            stroke('#6fd3ff', 1.8, SHIP);
          }, { turn: ship.turn, size: i ? 0.8 : 1.1, alpha: leaving(idle) });
        });
        return idle < PATIENCE + 1;
      },
    };
  },

  // The pictures tilt and shine like foil cards, and a tap deals a card
  'forge-table'() {
    const SIGNS = [
      ['#b4552d', 'M0-16Q12-4 9 6A9.500 9.500 0 0 1-9 6Q-9-1-4-5-3 0 0 0 4-6 0-16z'],
      ['#3f6f9c', 'M6-14A14 14 0 1 0 12 8 12 12 0 0 1 6-14z'],
      ['#4d7a46', 'M0 14V2M0 4Q-16 2-13-13 1-12 0 4 0-8 13-11 14 4 0 4z'],
      ['#7a5a9c', 'M-14 10V-8L-6 0 0-13 6 0 14-8V10z'],
    ];
    let cards = [];
    let [glow, light, tilted] = [null, 0, null];
    const level = () => {
      if (!tilted) return;
      tilted.classList.remove('tilt');
      for (const name of ['--turn-x', '--turn-y', '--shine-x', '--shine-y']) tilted.style.removeProperty(name);
      tilted = null;
    };
    const deal = ({ x, y, ground }, wait = 0) => {
      const { bottom, right } = view();
      cards.push({ x, y, ground, from: [right / 2, bottom + 80], age: -wait, turn: random(-0.35, 0.35), sign: pick(SIGNS) });
      cards = cards.slice(-9);
    };
    detail.addEventListener('pointerleave', level);
    return {
      move({ x, y, target }) {
        glow = { x, y };
        light = 1;
        const picture = target.closest('.zoom');
        if (picture !== tilted) level();
        if (!picture) return;
        tilted = picture;
        const { x: left, y: from, width: w, height: h } = place(picture);
        const [px, py] = [(x - left) / w, (y - from) / h];
        picture.classList.add('tilt');
        for (const [name, value] of [['--turn-x', `${(0.5 - py) * 9}deg`], ['--turn-y', `${(px - 0.5) * 11}deg`], ['--shine-x', `${px * 100}%`], ['--shine-y', `${py * 100}%`]]) picture.style.setProperty(name, value);
      },
      tap: (point) => deal(point),
      arrive({ x, y, ground }) {
        [-56, 0, 56].forEach((dx, i) => deal({ x: x + dx, y: y + Math.abs(dx) / 8, ground }, i * 0.16));
        cards.forEach((card, i) => (card.turn = (i - 1) * 0.16));
      },
      draw(dt) {
        light = Math.max(0, light - dt * 0.7);
        if (glow && light) {
          const gold = c.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 240);
          gold.addColorStop(0, `rgb(201 162 39 / ${0.3 * light})`);
          gold.addColorStop(1, 'rgb(201 162 39 / 0)');
          c.fillStyle = gold;
          c.fillRect(glow.x - 240, glow.y - 240, 480, 480);
        }
        let moving = light > 0;
        for (const card of cards) {
          card.age += dt;
          if (card.age < 1 || !card.ground) moving = true;
          if (card.age < 0) continue;
          const fly = 1 - (1 - clamp(card.age / 0.5, 0, 1)) ** 3;
          const flip = clamp((card.age - 0.45) / 0.4, 0, 1);
          at(card.from[0] + (card.x - card.from[0]) * fly, card.from[1] + (card.y - card.from[1]) * fly, () => {
            c.scale(Math.max(0.02, Math.abs(Math.cos(flip * Math.PI))), 1);
            box('#0006', -25, -35, 56, 78, 6);
            box('#c9a227', -28, -39, 56, 78, 6);
            if (flip < 0.5) {
              box('#2a2118', -25, -36, 50, 72, 4);
              stroke('#c9a227', 1.5, 'M0-24L15 0 0 24-15 0zM0-13L8 0 0 13-8 0z');
            } else {
              const [colour, path] = card.sign;
              box('#e9dcbc', -25, -36, 50, 72, 4);
              box(colour, -21, -32, 42, 38, 2);
              c.translate(0, -12);
              fill('#fff3c4', path);
              c.translate(0, 12);
              stroke('#8a7a58', 2, 'M-19 14H19M-19 20H15M-19 26H10');
            }
          }, { turn: card.turn + (1 - fly) * 3, alpha: fading(card) });
        }
        cards = cards.filter((card) => !gone(card));
        return moving;
      },
    };
  },

  // A lamp hangs at the pointer. All shadows fall away from it, as in the game.
  'shadow-side'() {
    const casting = all('h1, h2, h3, .picture, figure img, .button');
    // In parts of the window, so that the light also moves while scrolling
    let [lamp, aim] = [{ x: 0.75, y: 0 }, { x: innerWidth < 700 ? 0.9 : 0.5, y: 0.24 }];
    let dust = [];
    const hang = ({ x, y }) => {
      const { top: from } = view();
      aim = { x: x / width, y: clamp((y - from) / innerHeight, 0.06, 0.94) };
    };
    detail.classList.add('lit');
    return {
      early: true,
      move: hang,
      tap(point) {
        hang(point);
        for (let i = 0; i < 14; i++) dust.push({ x: point.x, y: point.y + 14, vx: random(-60, 60), vy: random(-20, 80), life: 1 });
      },
      draw(dt) {
        const ease = 1 - Math.exp(-dt * 6);
        lamp.x += (aim.x - lamp.x) * ease;
        lamp.y += (aim.y - lamp.y) * ease;
        const { top: from } = view();
        const [x, y] = [lamp.x * width, from + lamp.y * innerHeight];
        const swing = clamp((aim.x - lamp.x) * 1.2, -0.35, 0.35);
        const light = c.createRadialGradient(x, y + 10, 0, x, y + 10, 430);
        light.addColorStop(0, '#ffe3a340');
        light.addColorStop(0.35, '#ffc86120');
        light.addColorStop(1, '#ffc86100');
        c.fillStyle = light;
        c.fillRect(x - 430, y - 420, 860, 860);
        stroke('#1d0b26', 2.5, `M${x + swing * 90} ${from}L${x} ${y - 24}`);
        at(x, y, () => {
          dot('#fff6d8', 0, 3, 8);
          fill('#2f8f86', 'M-6-22H6L24 2Q0 9-24 2z');
          fill('#1f6a63', 'M1-22H6L24 2Q14 5 6 6z');
          box('#1d0b26', -4, -27, 8, 6, 2);
        }, { turn: swing });
        for (const element of casting) {
          const { x: left, y: above, width: w, height: h } = place(element);
          if (above + h < from - 200 || above > from + innerHeight + 200) continue;
          const [dx, dy] = [left + w / 2 - x, above + h / 2 - y];
          element.style.setProperty('--shadow-x', clamp(dx / 260, -1.6, 1.6).toFixed(3));
          element.style.setProperty('--shadow-y', clamp(dy / 260, -1.6, 1.6).toFixed(3));
        }
        for (const mote of dust) {
          mote.life -= dt * 0.8;
          mote.x += mote.vx * dt;
          mote.y += mote.vy * dt;
          dot(`rgb(255 227 163 / ${Math.max(0, mote.life)})`, mote.x, mote.y, 2.2);
        }
        dust = dust.filter(({ life }) => life > 0);
        return Math.hypot(aim.x - lamp.x, aim.y - lamp.y) > 0.0008 || dust.length > 0;
      },
    };
  },

  // You are the one in front, and your echoes take the same way. A tap leaves one behind that repeats your last steps.
  // On the way down the page, all of them change into the look of the part they are in.
  'i-was-here-before-me'() {
    // The figures of the game, from its src/board.ts
    const PLAYER = new Path2D('M8 34V16a12 12 0 0 1 24 0v18z');
    const ECHO = new Path2D('M8 34V16a12 12 0 0 1 24 0v18l-6-5-6 5-6-5z');
    const LOOKS = [
      { player: '#1f3fc4', echoes: ['#e8792d', '#2f9d94', '#d8527c'], pupil: '#3d0c12', shaded: true },
      { player: '#ff6f4e', echoes: ['#6ff0cf', '#c7a6ff', '#ffe07a'], pupil: '#06262d', shaded: true, glow: '#ffb38a' },
      { player: '#1d1a6b', echoes: ['#ff4d8d', '#1fa8ff', '#ffc400'], pupil: '#1d1a6b', slip: '#ff4d8d' },
    ];
    const parts = all('.look');
    const lookAt = (y) => LOOKS[Math.max(0, parts.findLastIndex((part) => place(part).y < y))];
    const GAP = 50;
    let me = null;
    let [target, way, steps, left, idle] = [null, [], [], [], 0];
    // Without the number of an echo, it is the player
    const figure = (x, y, side, alpha = 1, echo = -1) => {
      const look = lookAt(y);
      const isEcho = echo >= 0;
      const [path, colour] = isEcho ? [ECHO, look.echoes[echo]] : [PLAYER, look.player];
      at(x, y, () => {
        c.translate(-20, -34);
        if (look.glow && !isEcho) for (const radius of [30, 24, 19]) dot(`${look.glow}21`, 20, 20, radius);
        if (look.shaded) fill('#3d0c1226', 'M10 34l-8 4h22l8-4z');
        if (look.slip && !isEcho) at(-2.5, 1.5, () => fill(look.slip, path), { alpha });
        fill(look.glow && isEcho ? `${colour}73` : colour, path);
        if (look.glow && isEcho) stroke(colour, 2, path);
        if (look.slip && isEcho) at(2.5, 2, () => stroke(look.player, 1.6, path), { alpha });
        if (look.shaded && !(look.glow && isEcho)) fill('#0002', 'M8 34V16a12 12 0 0 1 7-10.900q-3 5.900-2.500 14.900t1.500 9z');
        for (const eye of [16, 25]) {
          dot('#fff', eye, 17, 3.6);
          dot(look.pupil, eye + side, 17, 1.8);
        }
      }, { size: 1.25, alpha });
    };
    const go = ({ x, y }) => {
      idle = 0;
      const { left: edge } = view();
      if (!me) {
        me = { x: edge - 40, y: y + 24, look: 1 };
        way = [{ ...me }];
      }
      // Next to the pointer, not below it
      target = { x: x - 26, y: y + 30 };
    };
    // The place on the way so many pixels behind the player
    const behind = (distance) => {
      for (let i = way.length - 1; i > 0; i--) {
        const [a, b] = [way[i], way[i - 1]];
        const part = Math.hypot(a.x - b.x, a.y - b.y);
        if (part >= distance) return { x: a.x + ((b.x - a.x) * distance) / part, y: a.y + ((b.y - a.y) * distance) / part, look: Math.sign(a.x - b.x) || 1 };
        distance -= part;
      }
      return way[0];
    };
    return {
      move: go,
      arrive: go,
      tap(point) {
        go(point);
        if (steps.length < 20) return;
        left.push({ steps: steps.slice(), age: 0, echo: left.length % 3 });
        left = left.slice(-3);
      },
      draw(dt) {
        idle += dt;
        const here = leaving(idle);
        const far = Math.hypot(target.x - me.x, target.y - me.y);
        const step = Math.min(far, Math.max(90, far * 4) * dt);
        const moving = far > 1;
        if (moving) {
          if (Math.abs(target.x - me.x) > 2) me.look = Math.sign(target.x - me.x);
          me.x += ((target.x - me.x) / far) * step;
          me.y += ((target.y - me.y) / far) * step;
          way.push({ ...me });
          if (way.length > 900) way.splice(0, 300);
          steps.push({ ...me, dt });
          if (steps.length > 260) steps.shift();
        }
        for (const echo of left) {
          echo.age += dt;
          let time = echo.age;
          const now = echo.steps.find((one) => (time -= one.dt) < 0);
          if (now) figure(now.x, now.y, now.look, 0.55 * clamp(echo.age * 3, 0, 1), echo.echo);
          else echo.done = true;
        }
        left = left.filter(({ done }) => !done);
        const hop = moving ? Math.abs(Math.sin((me.x + me.y) / 16)) * 5 : 0;
        for (let i = 3; i > 0; i--) {
          const echo = behind(i * GAP);
          figure(echo.x, echo.y - (hop * (4 - i)) / 4, echo.look, (0.85 - i * 0.12) * here, i - 1);
        }
        figure(me.x, me.y - hop, me.look, here);
        return idle < PATIENCE + 1 || left.length > 0;
      },
    };
  },

  // Who walks here leaves footprints in the mud, and rings on the water once the tide is in. A tap rings a bell.
  'ebb-and-toll'() {
    const SOLE = new Path2D('M-4-9Q0-13 4-9 6-3 3 1H-3Q-6-3-4-9ZM-3 4H3Q4 9 0 10-4 9-3 4Z');
    const BELL = new Path2D('M0-22Q13-22 14-4 15 9 22 15H-22Q-15 9-14-4-13-22 0-22Z');
    const SHADE = new Path2D('M0-22Q13-22 14-4 15 9 22 15H4Q11-4 0-22Z');
    const [LASTS, RINGS] = [2.6, 2.4];
    // The pictures of the coast would cover it
    layer.classList.add('above');
    let [traces, bells, last, side] = [[], [], null, 1];
    const water = detail.querySelector('.turning');
    const isWet = ({ x, y }) => {
      if (!water) return false;
      const sea = place(water);
      // The picture of both tides is dry on its left
      return y > sea.y + place(water.firstElementChild).height || (y > sea.y && x > width * 0.42);
    };
    const ring = ({ x, y }) => {
      bells.push({ x, y, age: 0 });
      if (bells.length > 4) bells.shift();
    };
    return {
      move(point) {
        const distance = last ? Math.hypot(point.x - last.x, point.y - last.y) : Infinity;
        const wet = isWet(point);
        if (distance < (wet ? 46 : 30)) return;
        if (last && distance < 300 && point.ground && !point.target.closest('.party')) {
          side = -side;
          const turn = Math.atan2(point.y - last.y, point.x - last.x);
          traces.push({ x: point.x - Math.sin(turn) * 8 * side, y: point.y + Math.cos(turn) * 8 * side, turn: turn + Math.PI / 2, wet, age: 0 });
          if (traces.length > 40) traces.shift();
        }
        last = point;
      },
      tap: ring,
      // Above the heads of the heroes
      place() {
        const party = detail.querySelector('.party');
        if (!party) return free();
        const { x, y, width: w } = place(party);
        return { x: x + w / 2, y: y - 26 };
      },
      arrive: ring,
      draw(dt) {
        for (const trace of traces) {
          trace.age += dt;
          const left = clamp(1 - trace.age / LASTS, 0, 1);
          if (trace.wet)
            at(trace.x, trace.y, () => {
              c.strokeStyle = '#e8f7f1';
              c.lineWidth = 2;
              c.beginPath();
              c.ellipse(0, 0, 6 + trace.age * 22, 2.5 + trace.age * 9, 0, 0, TAU);
              c.stroke();
            }, { alpha: left * 0.45 });
          else at(trace.x, trace.y, () => fill('#0b1a1c', SOLE), { turn: trace.turn, alpha: left * 0.5 });
        }
        for (const bell of bells) {
          bell.age += dt;
          const alpha = clamp((RINGS - bell.age) * 2, 0, 1);
          for (const start of [0, 0.45, 0.9]) {
            const age = bell.age - start;
            if (age <= 0) continue;
            at(bell.x, bell.y, () => {
              c.strokeStyle = '#ffd98a';
              c.lineWidth = 2.5;
              c.beginPath();
              c.arc(0, 0, 26 + age * 70, 0, TAU);
              c.stroke();
            }, { alpha: clamp(0.6 - age * 0.45, 0, 1) });
          }
          // It hangs from its top, the clapper comes after it
          const swing = Math.sin(bell.age * 7) * 0.5 * Math.exp(-bell.age);
          at(bell.x, bell.y - 24, () => {
            c.translate(0, 24);
            dot('#5b4318', -swing * 14, 18, 5);
            fill('#d8a850', BELL);
            fill('#a97c2f', SHADE);
            stroke('#5b4318', 3, 'M0-22V-27');
          }, { turn: swing, alpha, size: spring(Math.min(1, bell.age * 2)) });
        }
        traces = traces.filter((trace) => trace.age < LASTS);
        bells = bells.filter((bell) => bell.age < RINGS);
        return traces.length + bells.length > 0;
      },
    };
  },

  // The magpie of the game steals an E from a heading. Until it is back, only its outline in chalk is left.
  'who-took-the-e'() {
    // On top of the headings, and of the case file at the end
    layer.classList.add('above');
    const letters = [];
    for (const heading of all('h1, h2, h3')) {
      const parts = heading.textContent.split(/(e)/i).map((part) => {
        if (!/^e$/i.test(part)) return part;
        const letter = document.createElement('span');
        letter.className = 'letter';
        letter.textContent = part;
        letters.push(letter);
        return letter;
      });
      heading.replaceChildren(...parts);
    }
    // The flying magpie of the game, from its src/index.html, in the colours of its dark scheme. Its beak points to the left.
    const [BLACK, BLUE, WHITE, RIM] = ['#49423a', '#2c4f86', '#fffdf7', '#a08a5c'];
    const part = (colour, path, rim = colour === WHITE ? null : RIM) => ({ colour, path: new Path2D(path), rim });
    const TAIL = [part(BLUE, 'M140 92 226 122 222 134 134 108Z'), part(BLACK, 'M138 90 228 112 227 122 132 104Z')];
    const FAR_WING = [part(BLUE, 'M112 76C104 40 122 10 168 0 160 14 164 20 156 28 160 34 150 42 152 50 146 60 140 74 134 86Z')];
    const BODY = [part(BLACK, 'M56 74C76 60 112 66 144 92 134 112 92 116 68 102Z'), part(WHITE, 'M74 102C92 112 118 112 134 100 116 92 92 92 74 102Z')];
    const WING = [
      part(BLACK, 'M98 78C70 52 66 22 84 0 88 12 96 14 98 24 108 28 106 36 114 42 122 52 126 66 126 80Z'),
      part(WHITE, 'M97 74C84 58 78 38 82 20 94 34 106 54 114 76Z'),
    ];
    const HEAD = [part(BLACK, 'M38 80C38 62 56 56 68 62 80 68 82 86 74 96 62 106 40 100 38 80Z'), part('#756b5e', 'M41 74C28 74 16 80 6 88 20 92 34 92 42 89Z', null)];
    const LETTER = new Path2D('M-12-11H9V-3H4V-6H-2V-3H3V2H-2V5H4V2H9V10H-12V5H-9V-6H-12Z');
    const CLAW = new Path2D('M-14 0H14M-2 0 9-10M-2 0 9 10');
    // Where the magpie holds the letter, and the middle of its wings
    const BEAK = { x: 12, y: 103 };
    const SHOULDER = 85;
    const SIZE = innerWidth < 700 ? 0.5 : 0.66;
    const [COMES, TAKES, LEAVES] = [0.9, 0.25, 1];
    const BACK = 7000;
    let [bird, next, prints] = [null, null, []];

    const draw = (parts) => {
      for (const { colour, path, rim } of parts) {
        fill(colour, path);
        if (rim) stroke(rim, 1.6, path);
      }
    };
    const flap = (parts, wing) => {
      c.save();
      c.translate(0, SHOULDER * (1 - wing));
      c.scale(1, wing);
      draw(parts);
      c.restore();
    };
    // x and y are the place of the beak
    const drawMagpie = (x, y, side, wing, loot) =>
      at(x, y, () => {
        c.scale(side, 1);
        c.translate(-BEAK.x, -BEAK.y);
        draw(TAIL);
        flap(FAR_WING, wing);
        draw(BODY);
        flap(WING, wing);
        draw(HEAD);
        dot(WHITE, 55, 76, 5);
        dot('#1b1713', 53.6, 76, 2.8);
        if (!loot) return;
        c.translate(BEAK.x, BEAK.y);
        // The letter must not be mirrored
        c.scale(side, 1);
        c.rotate(0.24 * side);
        box('#8d887b', -17, -17, 34, 36, 2.5);
        box('#f1efe9', -17, -17, 31, 32, 2);
        fill('#b8231a', LETTER);
      }, { size: SIZE });

    const middle = (letter) => {
      const { x, y, width: w, height: h } = place(letter);
      return { x: x + w / 2, y: y + h / 2 };
    };
    const visible = () => {
      const { top: from, bottom } = view();
      return letters.filter((letter) => {
        const { y, height } = place(letter);
        return !letter.classList.contains('taken') && y > from && y + height < bottom;
      });
    };
    const tap = (point) => {
      // There is only one thief. It comes back for the last tap.
      if (bird) {
        next = point;
        return;
      }
      const distance = (letter) => Math.hypot(middle(letter).x - point.x, middle(letter).y - point.y);
      const letter = visible().toSorted((a, b) => distance(a) - distance(b))[0];
      if (letter) {
        const target = middle(letter);
        // It comes and leaves over the closer edge, so it stays away from the pictures and links beside a heading
        const edge = target.x < width / 2 ? -1 : 1;
        bird = { letter, target, edge, away: (edge < 0 ? target.x : width - target.x) + 240 * SIZE, age: 0 };
        return;
      }
      // No E left to steal here. The thief has already been there.
      const colour = point.target.closest('.news li') ? '#1b1713' : '#f0d9b0';
      const turn = random(-0.5, 0.5);
      [-1, 1].forEach((side, i) => prints.push({ x: point.x + side * 13, y: point.y + side * 7, turn: turn + side * 0.15, colour, age: -i * 0.18 }));
      prints = prints.slice(-24);
    };
    const steal = (letter) => {
      bird.loot = true;
      letter.classList.remove('back');
      letter.classList.add('taken');
      setTimeout(() => letter.classList.replace('taken', 'back'), BACK);
    };
    const title = letters.findLast((letter) => letter.closest('h1') && letter.textContent === 'E');
    return {
      // It begins with the E in the name of the game, or with another one for who is already further down
      place() {
        const { top: from, bottom } = view();
        const first = title && middle(title).y > from + 60 ? title : visible().find((letter) => middle(letter).y > from + 60 && middle(letter).y < bottom - 30);
        return first && { ...middle(first), target: first, ground: false };
      },
      tap,
      arrive: tap,
      draw(dt, now) {
        for (const print of prints) {
          print.age += dt;
          if (print.age > 0) at(print.x, print.y, () => stroke(print.colour, 3.2, CLAW), { size: 0.7, turn: print.turn, alpha: 0.8 * clamp(STAY + 1 - print.age, 0, 1) });
        }
        prints = prints.filter(({ age }) => age < STAY + 1);
        if (bird) {
          bird.age += dt;
          const { letter, target, edge, away, age } = bird;
          if (age > COMES && !bird.loot) steal(letter);
          const comes = 1 - (1 - clamp(age / COMES, 0, 1)) ** 2;
          const leaves = clamp((age - COMES - TAKES) / LEAVES, 0, 1) ** 2;
          const far = 1 - comes + leaves;
          // Looks to the letter, and turns around with it
          const side = leaves > 0 ? -edge : edge;
          const wing = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos((now / 220) * Math.PI));
          drawMagpie(target.x + edge * away * far, target.y - 90 * far, side, wing, bird.loot);
          if (leaves === 1) {
            bird = null;
            if (next) tap(next);
            next = null;
          }
        }
        return Boolean(bird) || prints.length > 0;
      },
    };
  },

  // A tap digs up the ground, and the hedgehog comes running and gets the blame
  'blame-the-hedgehog'() {
    let [hills, crumbs, hedgehog] = [[], [], null];
    const SPEED = 330;
    const dig = ({ x, y, ground }) => {
      hills.push({ x, y, ground, age: 0 });
      hills = hills.slice(-24);
      for (let i = 0; i < 9; i++) crumbs.push({ x, y: y - 10, vx: random(-120, 120), vy: random(-230, -90), size: random(2, 4.5), life: 1 });
      const { left, right } = view();
      // From the side that is further away, so that there is something to see
      hedgehog ??= { x: x > (left + right) / 2 ? left - 50 : right + 50, y: y + 8, step: 0, side: 1 };
      Object.assign(hedgehog, { target: { x, y }, wait: 2.2, away: null });
    };
    const spines = (radius, inner) => {
      const path = new Path2D();
      for (let i = 0; i <= 18; i++) {
        const angle = Math.PI * (0.94 + (i / 18) * 0.92);
        const r = i % 2 ? radius : inner;
        path.lineTo(Math.cos(angle) * r, Math.sin(angle) * r * 0.9);
      }
      path.closePath();
      return path;
    };
    const [outer, inner] = [spines(30, 23), spines(24, 18)];
    const drawHedgehog = ({ step, side, startled }) => {
      c.scale(side, 1);
      const swing = startled ? 0 : Math.sin(step) * 5;
      stroke('#b57a50', 5, `M-12 6L${-12 + swing} 14M10 6L${10 - swing} 14`);
      fill('#5b3b2a', outer);
      fill('#f7dfb8', 'M4-14Q24-14 35 1 37 5 32 7 18 12-20 9-24 2-10-2 4-4 4-14z');
      fill('#8a5f42', inner);
      dot('#c98f63', 11, -10, 5);
      dot('#2b1a30', 35, 2, 3.4);
      dot('#fffdf4', 21, -4, startled ? 5.5 : 4);
      dot('#1c1628', 22, -4, 2.2);
      if (startled) {
        dot('#7a3f26', 27, 6, 2);
        stroke('#ffcf45', 3.5, 'M30-34V-24M30-18V-17.900');
      }
    };
    return {
      tap: dig,
      arrive: dig,
      draw(dt) {
        let moving = false;
        for (const hill of hills) {
          hill.age += dt;
          moving ||= hill.age < 1 || !hill.ground;
          at(hill.x, hill.y, () => {
            fill('#8a5732', 'M-30 8Q-18-22 0-22T30 8z');
            fill('#643c20', 'M0-22Q18-22 30 8H10Q10-10 0-22z');
            c.fillStyle = '#3b2212';
            c.beginPath();
            c.ellipse(0, -18, 12, 5, 0, 0, TAU);
            c.fill();
          }, { size: spring(hill.age) * fading(hill) });
        }
        hills = hills.filter((hill) => !gone(hill));
        for (const crumb of crumbs) {
          crumb.life -= dt * 1.2;
          crumb.vy += 520 * dt;
          crumb.x += crumb.vx * dt;
          crumb.y += crumb.vy * dt;
          at(crumb.x, crumb.y, () => dot('#8a5732', 0, 0, crumb.size), { alpha: Math.max(0, crumb.life) });
        }
        crumbs = crumbs.filter(({ life }) => life > 0);
        if (hedgehog) {
          const { left, right } = view();
          // It stops next to the hill, on the side it comes from, and leaves that way too
          hedgehog.away ??= hedgehog.x < hedgehog.target.x ? -1 : 1;
          const leaves = hedgehog.wait <= 0;
          const x = leaves ? (hedgehog.away < 0 ? left - 60 : right + 60) : hedgehog.target.x + hedgehog.away * 66;
          const y = hedgehog.target.y;
          const far = Math.hypot(x - hedgehog.x, y - hedgehog.y);
          const go = Math.min(1, (SPEED * dt) / Math.max(far, 1));
          const there = far < 2;
          if (there && leaves) hedgehog = null;
          else {
            if (there) hedgehog.wait -= dt;
            hedgehog.side = there ? -hedgehog.away : Math.sign(x - hedgehog.x) || 1;
            hedgehog.x += (x - hedgehog.x) * go;
            hedgehog.y += (y - hedgehog.y) * go;
            hedgehog.step += dt * 22;
            hedgehog.startled = there;
            at(hedgehog.x, hedgehog.y - (there ? 0 : Math.abs(Math.sin(hedgehog.step)) * 3), () => drawHedgehog(hedgehog));
          }
        }
        return moving || crumbs.length > 0 || hedgehog !== null;
      },
    };
  },
};

let [effect, frame, timer, before, asleep] = [null, 0, 0, 0, false];

function wake() {
  if (!effect || frame) return;
  clearTimeout(timer);
  if (!asleep) before = performance.now();
  frame = requestAnimationFrame(render);
}

function render() {
  frame = 0;
  const now = performance.now();
  // One leap after a rest that "draw" asked for, otherwise small steps
  const seconds = clamp((now - before) / 1000, 0.001, asleep ? Infinity : 0.05);
  asleep = false;
  before = now;
  fit();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(scale, 0, 0, scale, 0, -top * scale);
  const more = started ? effect.draw(seconds, now) : false;
  if (more === true) frame = requestAnimationFrame(render);
  else if (more) {
    asleep = true;
    timer = setTimeout(wake, more);
  }
}

// The canvas around the visible part of the page. A new size empties it, so only if necessary.
function fit() {
  const page = layer.getBoundingClientRect();
  const height = Math.min(page.height, innerHeight * 2);
  const half = innerHeight / 2;
  width = page.width;
  scale = Math.min(devicePixelRatio, 2);
  top = clamp(Math.floor(-page.top / half) * half - half / 2, 0, page.height - height);
  canvas.style.top = `${top}px`;
  const size = [Math.round(width * scale), Math.round(height * scale)];
  if (canvas.width === size[0] && canvas.height === size[1]) return;
  [canvas.width, canvas.height] = size;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

let started = false;
function run(name, point) {
  if (calm.matches || document.querySelector('.viewer[open]')) return;
  started = true;
  effect[name]?.(point);
  wake();
}

const pointOf = ({ clientX, clientY, target }) => {
  const page = detail.getBoundingClientRect();
  return { x: clientX - page.left, y: clientY - page.top, target, ground: !target.closest('a, button, p, h1, h2, h3, li, figure') };
};

// An empty place at the end of the first band, below the words or the picture
function free() {
  const [words, band] = [detail.querySelector('.words'), detail.querySelector('.game')].map(place);
  // A page with a scene has none
  const picture = detail.querySelector('.picture') && place(detail.querySelector('.picture'));
  const beside = picture && picture.y < words.y + words.height && picture.x > words.x;
  const x = beside ? picture.x + picture.width / 2 : width * 0.72;
  const from = beside ? picture.y + picture.height : words.y + words.height;
  // On a phone, that is so narrow that what lands there touches the text below and has to leave again
  return { x, y: (from + band.y + band.height) / 2 + 10, target: detail, ground: Boolean(beside) };
}

function start() {
  effect = effects[detail.dataset.game]();
  detail.prepend(layer);
  fit();
  detail.addEventListener('pointermove', (event) => event.pointerType !== 'touch' && run('move', pointOf(event)));
  detail.addEventListener('click', (event) => {
    // Neither for links and pictures nor for someone who selects a text
    if (event.target.closest('a, button') || !getSelection().isCollapsed) return;
    run('tap', pointOf(event));
  });
  addEventListener('scroll', () => started && run('scroll'), { passive: true });
  addEventListener('resize', () => started && wake());
  // Shows once what there is to discover. The canvas needs the fonts of the page.
  const arrive = () => {
    const point = effect.place?.() ?? free();
    if (!effect.early && (point.y > view().bottom - 30 || point.y < view().top + 60)) return;
    removeEventListener('scroll', arrive);
    run('arrive', point);
  };
  document.fonts.ready.then(() =>
    setTimeout(() => {
      addEventListener('scroll', arrive, { passive: true });
      arrive();
    }, 700),
  );
}
if (detail && effects[detail.dataset.game] && !calm.matches) start();
