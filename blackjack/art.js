'use strict';

// Draw small bitmaps once, then scale with nearest-neighbour sampling.
const Artwork = (() => {
  const cache = new Map();
  const ink = '#163f38', paper = '#fffdf1', gold = '#ffda80';
  const letters = {
    A:[28,54,99,99,127,99,99,99,99], 2:[62,99,3,6,12,24,48,96,127],
    3:[126,3,3,6,30,6,3,99,62], 4:[6,14,30,54,102,127,6,6,6],
    5:[127,96,96,126,3,3,3,99,62], 6:[30,48,96,126,99,99,99,99,62],
    7:[127,3,6,6,12,12,24,24,24], 8:[62,99,99,99,62,99,99,99,62],
    9:[62,99,99,99,63,3,3,6,60], 10:[398,987,411,411,411,411,411,411,974],
    J:[31,6,6,6,6,6,102,102,60], Q:[62,99,99,99,99,99,107,54,29],
    K:[99,102,108,120,112,120,108,102,99]
  };
  const icons = {
    '♥':[0,396,990,1023,1023,510,252,120,48,0],
    '♦':[0,48,120,252,510,510,252,120,48,0],
    '♠':[48,120,252,510,1023,1023,510,48,48,120],
    '♣':[120,252,252,120,510,1023,1023,510,48,120]
  };
  const small = {
    '♥':[10,31,31,14,4], '♦':[4,14,31,14,4],
    '♠':[4,14,31,31,4], '♣':[4,14,27,31,4]
  };
  function sprite(key, width, height, draw) {
    if (!cache.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      function rect(color, x, y, w = 1, h = 1) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
      }
      function stamp(rows, bits, color, x, y, scale = 1) {
        rows.forEach((row, i) => {
          for (let j = 0; j < bits; j++) {
            if (row & (1 << (bits - j - 1))) rect(color, x + j * scale, y + i * scale, scale, scale);
          }
        });
      }
      draw(ctx, rect, stamp);
      cache.set(key, canvas.toDataURL());
    }
    return cache.get(key);
  }

  function card(rank, suit) {
    return sprite(rank ? rank + suit : 'back', 36, 50, (ctx, rect, stamp) => {
      rect('#b4c9bb', 2, 1, 32, 49);
      rect('#b4c9bb', 1, 2, 34, 47);
      rect(paper, 2, 0, 32, 48);
      rect(paper, 1, 1, 34, 46);
      rect(paper, 0, 2, 36, 44);
      if (!rank) {
        rect('#154e4c', 2, 2, 32, 44);
        rect('#69ad97', 3, 3, 30, 42);
        rect('#1a685b', 4, 4, 28, 40);
        for (let y = 5; y < 44; y += 4) {
          for (let x = 5 + (y % 8 === 1 ? 4 : 0); x < 32; x += 8) {
            rect('#559481', x, y, 2, 1);
          }
        }
        for (let y = -10; y <= 10; y++) {
          const w = 10 - Math.abs(y);
          rect('#104d44', 17 - w, 24 + y, 2 * w + 2, 1);
          rect('#ebc474', 17 - w, 24 + y);
          rect('#ebc474', 18 + w, 24 + y);
        }
        stamp(icons['♠'], 10, gold, 13, 19);
        return;
      }
      const color = '♥♦'.includes(suit) ? '#cc433e' : ink;
      stamp(icons[suit], 10, color, 8, 14, 2);
      for (let i = 0; i < 2; i++) {
        stamp(letters[rank], rank === '10' ? 10 : 7, color, 2, 2);
        stamp(small[suit], 5, color, 3, 12);
        ctx.transform(-1, 0, 0, -1, 36, 48);
      }
    });
  }

  const colors = [
    ['#207c67','#115346','#46a987'], ['#cc5147','#903433','#ed7d62'],
    ['#376794','#27476d','#639ac0'], ['#83558b','#58395f','#b783b5'],
    ['#28453f','#132c29','#57736c']
  ];
  function chip(index) {
    return sprite('chip' + index, 36, 38, (_, rect) => {
      const [base, dark, light] = colors[index];
      for (let offset of [2, 0]) {
        for (let y = 0; y < 36; y++) for (let x = 0; x < 36; x++) {
          const dx = x - 17.5, dy = y - 17.5;
          const r = Math.hypot(dx, dy);
          if (r > 17.9) continue;
          const stripe = Math.cos(Math.atan2(dy, dx) * 8) > .32;
          let color = base;
          if (r > 16.9) color = ink;
          else if (r > 12.8) color = stripe ? paper : dy < 0 ? light : base;
          else if (r > 11.9) color = dark;
          else if (r > 10.9) color = light;
          else if (r > 10 && stripe) color = paper;
          if (offset && r <= 16.9) color = stripe ? '#c9bda3' : dark;
          rect(color, x, y + offset);
        }
      }
    });
  }
  return { card, chip };
})();
