'use strict';

const { Game, score, denominations } = Blackjack;
const $ = id => document.getElementById(id);
const format = n => n.toLocaleString('en-US');
const signed = n => (n > 0 ? '+' : '') + format(n);
const parse = el => {
  const value = el.value.trim();
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) ? Number(value.replaceAll(',', '')) : 0;
};
let game, timer, historyBets, drag;
// Keep sounds short and local. A browser may block audio until a user gesture.
let audio;
function enableAudio() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* Play silently when the device has no available audio output. */ }
}
function sound(type) {
  if (!audio || audio.state === 'closed') return;
  const now = audio.currentTime;
  function pulse(hz, delay, level, length) {
    const tone = audio.createOscillator(), volume = audio.createGain();
    const start = now + delay;
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(level, start + .002);
    volume.gain.exponentialRampToValueAtTime(.0001, start + length);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + length);
  }
  if (type === 'chip') {
    pulse(1070, 0, .048, .075);
    pulse(2080, .003, .022, .052);
    pulse(765, .035, .033, .066);
    return;
  }
  const noise = audio.createBuffer(1, Math.ceil(.115 * audio.sampleRate), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
  const volume = audio.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(900, now + .1);
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(.075, now + .025);
  volume.gain.exponentialRampToValueAtTime(.0001, now + .115);
  source.connect(filter).connect(volume).connect(audio.destination);
  source.start();
  pulse(360, .11, .029, .048);
}

function paintCards() {
  $('coverKing').setAttribute('href', Artwork.card('K', '♥'));
  $('coverAce').setAttribute('href', Artwork.card('A', '♠'));
  $('deck').style.backgroundImage = 'url(' + Artwork.card() + ')';
}
paintCards();

let english = true;
const t = (en, zh) => english ? en : zh;
const englishSuits = { '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs', '♠': 'spades' };
const results = { '投降': 'Surrender', '爆牌': 'Bust', '平局': 'Push', '庄家天生 21 点': 'Dealer blackjack', '天生 21 点': 'Blackjack!', '赢': 'Win', '输': 'Loss' };
const outcome = result => t(results[result], result);
const bankError = () => t('Enter a whole number from 1 to 999,999,999.', '请输入 1 到 999,999,999 之间的整数。');
const labels = Array.from(document.querySelectorAll('[data-zh]'), el => [el, el.textContent]);

$('language').onclick = () => {
  english = !english;
  document.documentElement.lang = t('en', 'zh-CN');
  document.title = t('Blackjack', '21 点') + ' · Pocket Apps';
  $('language').textContent = t('中文', 'English');
  $('language').lang = t('zh-CN', 'en');
  for (const [el, en] of labels) el.textContent = t(en, el.dataset.zh);
  if ($('error').textContent) $('error').textContent = bankError();
  if (!game) return;
  for (const chip of chips.children) {
    chip.setAttribute('aria-label', t('Bet ', '下注 ') + format(Number(chip.value)));
  }
  if (game.phase === 'betting') {
    $('dealer').querySelector('.caption').textContent = t('Dealer', '庄家');
    updateBet();
  } else if (!moving) {
    render();
  }
};

const initial = $('initial'), amount = $('amount'), chips = $('chips');
const presets = document.querySelectorAll('.presets button');
const actions = document.querySelectorAll('[data-action]');

$('rules').onclick = () => $('help').showModal();
$('reset').onclick = () => $('confirm').showModal();
$('confirm').querySelector('form').onsubmit = e => {
  if (e.submitter?.value !== 'reset') return;
  e.preventDefault();
  $('confirm').close();
  showSetup();
};
function showSetup() {
  clearTimeout(timer);
  moving = false;
  $('setup').hidden = false;
  $('game').hidden = $('reset').hidden = true;
  game = null;
  initial.focus();
  initial.select();
}

function markPreset() {
  $('error').textContent = '';
  presets.forEach(b => b.setAttribute('aria-pressed', b.textContent === format(parse(initial))));
}
presets.forEach(b => b.onclick = () => {
  initial.value = b.textContent;
  markPreset();
});
initial.oninput = markPreset;
initial.onfocus = () => initial.select();
markPreset();

$('buyin').onsubmit = e => {
  e.preventDefault();
  const bank = parse(initial);
  if (!bank || bank > 999999999) {
    $('error').textContent = bankError();
    return;
  }
  enableAudio();
  initial.value = format(bank);
  game = new Game(bank);
  $('setup').hidden = true;
  $('game').hidden = $('reset').hidden = false;
  chips.replaceChildren();
  for (const n of denominations(bank)) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.style.backgroundImage = 'url(' + Artwork.chip(chips.children.length) + ')';
    chip.value = n;
    chip.setAttribute('aria-label', t('Bet ', '下注 ') + format(n));
    const label = n >= 1000000 ? n / 1000000 + 'M' : n >= 1000 ? n / 1000 + 'k' : n;
    if (String(label).length > 3) chip.classList.add('compact');
    chip.innerHTML = '<span>' + label + '</span>';
    chip.title = format(n);
    chip.onclick = e => {
      if (e.detail && chip.dragged) return;
      setBet(parse(amount) + n);
    };
    chip.onpointerdown = startDrag;
    chips.append(chip);
  }
  startBetting();
};

function startBetting() {
  game.prepare();
  historyBets = [];
  amount.value = '';
  $('betting').hidden = false;
  $('play').hidden = true;
  $('dealer').innerHTML = '<div class="hand"><div class="caption">' + t('Dealer', '庄家') + '</div><div class="cards empty"><div class="card"></div><div class="card"></div></div></div>';
  $('player').className = '';
  $('player').innerHTML = '<div id="target"><span></span><strong></strong></div>';
  updateBet();
}

function showStats(pending = 0) {
  const inPlay = game.phase !== 'done';
  const profit = game.balance + (inPlay ? game.stake : 0) - game.initial;
  $('balance').textContent = format(game.balance - pending);
  $('stake').textContent = format(game.stake + pending);
  $('profit').textContent = signed(profit);
  $('profit').className = profit > 0 ? 'positive' : profit < 0 ? 'negative' : '';
  for (const el of document.querySelectorAll('#stats strong')) {
    el.classList.toggle('long', el.textContent.length >= 8);
  }
}

function updateBet() {
  const n = parse(amount);
  const invalid = n > game.balance || (!n && !!amount.value);
  const pending = invalid ? 0 : n;
  showStats(pending);
  $('target').firstElementChild.textContent = pending ? t('Bet', '本局下注') : t('Drop chips here', '拖入筹码');
  $('target').lastElementChild.textContent = pending ? format(pending) : '';
  $('deal').disabled = !pending;
  $('repeat').hidden = !game.lastBet;
  $('repeat').disabled = game.lastBet > game.balance;
  $('all').disabled = n === Math.floor(game.balance);
  $('clear').disabled = !amount.value;
  $('undo').disabled = !historyBets.length;
  for (const chip of chips.children) chip.disabled = pending + Number(chip.value) > game.balance;
  $('betHint').classList.toggle('bad', invalid);
  const limit = format(Math.floor(game.balance));
  $('betHint').textContent = invalid ?
    t('Enter a whole number from 1 to ' + limit, '请输入 1 到 ' + limit + ' 之间的整数') :
    t('Tap or drag a chip, or enter a bet.', '点击筹码或拖到牌桌，也可以直接输入金额');
}

function setBet(n) {
  if (game.phase !== 'betting' || n > game.balance) return;
  if (n > 0) sound('chip');
  historyBets.push(amount.value);
  amount.value = n ? format(n) : '';
  updateBet();
}
$('all').onclick = () => setBet(Math.floor(game.balance));
$('repeat').onclick = () => setBet(game.lastBet);
$('clear').onclick = () => setBet(0);
$('undo').onclick = () => {
  amount.value = historyBets.pop() || '';
  updateBet();
};
amount.onfocus = () => {
  if (parse(amount)) amount.value = String(parse(amount));
  amount.select();
};
amount.onbeforeinput = () => historyBets.push(amount.value);
amount.oninput = updateBet;
amount.onblur = () => { if (parse(amount)) amount.value = format(parse(amount)); };
amount.onkeydown = e => { if (e.key === 'Enter') $('deal').click(); };

function startDrag(e) {
  if (!e.isPrimary || e.button !== 0 || drag) return;
  const chip = e.currentTarget;
  chip.dragged = false;
  chip.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, chip };
}
function overFelt(e) {
  const rect = $('felt').getBoundingClientRect();
  return e.clientX >= rect.left && e.clientX <= rect.right &&
         e.clientY >= rect.top && e.clientY <= rect.bottom;
}
window.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    // Captured pointers can also generate a click after a drag.
    drag.chip.dragged = true;
    drag.ghost = drag.chip.cloneNode(true);
    drag.ghost.classList.add('drag');
    drag.ghost.setAttribute('aria-hidden', 'true');
    $('game').append(drag.ghost);
  }
  drag.ghost.style.left = e.clientX + 'px';
  drag.ghost.style.top = e.clientY + 'px';
  $('felt').classList.toggle('over', overFelt(e));
});
function finishDrag(e) {
  if (!drag || drag.id !== e.pointerId) return;
  if (drag.ghost) {
    drag.ghost.remove();
    $('felt').classList.remove('over');
    if (e.type === 'pointerup' && overFelt(e)) setBet(parse(amount) + Number(drag.chip.value));
  }
  drag = null;
}
window.addEventListener('pointerup', finishDrag);
window.addEventListener('pointercancel', finishDrag);

function deal() {
  const bet = parse(amount);
  if (game.phase !== 'betting' || !bet || bet > game.balance) return;
  enableAudio();
  seen.delete(back);
  game.deal(bet);
  $('betting').hidden = true;
  $('play').hidden = false;
  render();
}
$('deal').onclick = deal;
$('next').onclick = startBetting;
$('again').onclick = () => {
  if (game.balance < 1) return showSetup();
  startBetting();
  setBet(game.lastBet);
  deal();
};
for (const button of actions) {
  button.onclick = () => {
    if (moving || !game.can(button.dataset.action)) return;
    game.act(button.dataset.action);
    render();
  };
}

const suits = { '♥': '红心', '♦': '方块', '♣': '梅花', '♠': '黑桃' };
const seen = new WeakSet();
const back = {};
let moving = false;

function cardHTML(card, incoming) {
  if (!seen.has(card)) return '<div class="card waiting" aria-hidden="true"></div>';
  const name = card === back ? t('Face-down card', '暗牌') : t(card.rank + ' of ' + englishSuits[card.suit], suits[card.suit] + card.rank);
  const css = card === incoming ? ' arriving' : '';
  return '<img class="card' + css + '" draggable="false" alt="' + name +
    '" src="' + Artwork.card(card.rank, card.suit) + '">';
}

function handHTML(label, cards, active, info, incoming) {
  const visible = cards.filter(c => c !== back && seen.has(c));
  const { soft, total } = score(visible);
  const points = soft && total < 21 ? (total - 10) + ' / ' + total : total || '–';
  return '<div class="hand' + (active ? ' active' : '') + '">' +
    '<div class="caption">' + label + '<b>' + points + '</b></div>' +
    '<div class="cards" style="--n:' + cards.length + '">' + cards.map(c => cardHTML(c, incoming)).join('') +
    '</div>' + (info ? '<div class="outcome">' + info + '</div>' : '') + '</div>';
}

function drawTable(incoming) {
  const { phase, hands, dealer, index } = game;
  const multi = hands.length > 1;
  const shown = seen.has(dealer[1]) ? dealer : [dealer[0], back];
  $('dealer').innerHTML = handHTML(t('Dealer', '庄家'), shown, false, '', incoming);
  $('player').className = multi ? 'multi' : '';
  $('player').innerHTML = hands.map((h, i) => {
    const active = phase === 'playing' && index === i && !moving;
    let info = '';
    if (multi) info = phase === 'done' ? outcome(h.result) + ' ' + signed(h.net) :
      (score(h.cards.filter(c => seen.has(c))).total > 21 ? t('Bust', '爆牌') : t('Bet ', '下注 ') + format(h.bet));
    return handHTML(multi ? t('Hand ' + (i + 1), '第 ' + (i + 1) + ' 手') : t('Your hand', '你的牌'), h.cards, active, info, incoming);
  }).join('');
}

function animateCard(card) {
  const flip = card === game.dealer[1];
  sound('card');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (flip && !reduced) {
    const hidden = $('dealer').querySelector('.card:nth-child(2)');
    hidden.classList.add('fold');
    timer = setTimeout(() => {
      seen.add(card);
      drawTable(card);
      $('dealer').querySelector('.arriving').classList.add('unfold');
      timer = setTimeout(() => render(), 125);
    }, 110);
    return;
  }
  seen.add(card);
  drawTable(card);
  if (reduced) {
    document.querySelector('#felt .arriving').classList.add('appear');
  } else {
    const el = document.querySelector('#felt .arriving');
    const deck = $('deck').getBoundingClientRect(), target = el.getBoundingClientRect();
    el.style.setProperty('--dx', (deck.left + deck.width / 2 - target.left - target.width / 2) + 'px');
    el.style.setProperty('--dy', (deck.top + deck.height / 2 - target.top - target.height / 2) + 'px');
    el.style.setProperty('--scale', deck.width / target.width);
    el.classList.add('fly');
  }
  timer = setTimeout(() => render(), reduced ? 190 : 225);
}

// Reserve the final card slots so earlier cards never jump when the next one lands.
function render() {
  clearTimeout(timer);
  showStats();
  const { phase, hands, dealer, index, balance, insurance, insuranceNet, lastBet, net } = game;
  const done = phase === 'done';
  const multi = hands.length > 1;
  let incoming;
  if (!seen.has(back)) {
    incoming = [hands[0].cards[0], dealer[0], hands[0].cards[1], back].find(c => !seen.has(c));
  } else {
    incoming = hands.flatMap(h => h.cards).find(c => !seen.has(c));
    if (!incoming && phase === 'dealer') incoming = dealer.find(c => !seen.has(c));
  }
  moving = !!incoming;
  if (moving) {
    $('insurance').hidden = $('result').hidden = true;
    $('actions').hidden = false;
    for (const b of actions) b.disabled = true;
    $('turn').className = '';
    $('turn').textContent = incoming === dealer[1] ? t('Dealer reveals', '庄家亮牌') : t('Dealing…', '发牌中…');
    animateCard(incoming);
    return;
  }
  drawTable();
  $('insurance').hidden = phase !== 'insurance';
  $('actions').hidden = phase !== 'playing' && phase !== 'dealer';
  $('result').hidden = !done;
  for (const b of actions) b.disabled = !game.can(b.dataset.action);
  const turn = $('turn');
  turn.className = '';
  if (phase === 'insurance') {
    turn.innerHTML = t('Dealer shows an ace. Take insurance?<small>Insurance pays 2:1 on dealer blackjack.</small>', '庄家明牌是 A，要买保险吗？<small>若庄家天生 21 点，保险赔 2:1</small>');
    $('insurance').lastElementChild.textContent = t('Insure for ', '买保险 ') + format(lastBet / 2);
  } else if (phase === 'playing') {
    turn.textContent = multi ? t('Play hand ' + (index + 1), '轮到第 ' + (index + 1) + ' 手') : t('Your turn', '轮到你了');
    if (insurance) turn.innerHTML += t('<small>Insurance ', '<small>保险 ') + signed(insuranceNet) + '</small>';
  } else if (phase === 'dealer') {
    turn.textContent = score(dealer).total > 21 ? t('Dealer busts', '庄家爆牌') : t('Dealer reveals', '庄家亮牌');
    timer = setTimeout(() => { game.dealerStep(); render(); }, 405);
  } else {
    const lost = balance < 1;
    const description = multi ? t('Round total', '本局合计') :
      (score(dealer).total > 21 && hands[0].result === '赢' ? t('Dealer busts. You win!', '庄家爆牌，你赢了') : outcome(hands[0].result));
    turn.textContent = description + '　' + signed(net);
    turn.className = net > 0 ? 'positive' : net < 0 ? 'negative' : '';
    if (insurance) turn.innerHTML += t('<small>Includes insurance ', '<small>含保险 ') + signed(insuranceNet) + '</small>';
    if (lost) turn.innerHTML += t('<small>Less than one chip left. Restart to play again.</small>', '<small>可用筹码不足 1 枚，请重新开始。</small>');
    $('next').hidden = lost;
    $('again').hidden = !lost && lastBet > balance;
    $('again').textContent = lost ? t('Restart', '重新开始') : t('Bet again · ', '再押 ') + format(lastBet);
  }
}
