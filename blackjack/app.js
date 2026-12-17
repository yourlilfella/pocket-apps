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
const initial = $('initial'), amount = $('amount'), chips = $('chips');
const presets = document.querySelectorAll('.presets button');
const actions = document.querySelectorAll('[data-action]');

$('rules').onclick = () => $('help').showModal();
$('reset').onclick = () => {
  $('confirm').returnValue = '';
  $('confirm').showModal();
};
$('confirm').onclose = () => {
  if ($('confirm').returnValue === 'reset') showSetup();
};
function showSetup() {
  clearTimeout(timer);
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
    $('error').textContent = '请输入 1 到 999,999,999 之间的整数。';
    return;
  }
  initial.value = format(bank);
  game = new Game(bank);
  $('setup').hidden = true;
  $('game').hidden = $('reset').hidden = false;
  chips.replaceChildren();
  for (const n of denominations(bank)) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.value = n;
    chip.setAttribute('aria-label', '下注 ' + format(n));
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
  $('dealer').innerHTML = '<div class="hand"><div class="caption">庄家</div><div class="cards empty"><div class="card"></div><div class="card"></div></div></div>';
  $('player').className = '';
  $('player').innerHTML = '<div id="target"><span>拖入筹码</span><strong></strong></div>';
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
  $('target').firstElementChild.textContent = pending ? '本局下注' : '拖入筹码';
  $('target').lastElementChild.textContent = pending ? format(pending) : '';
  $('deal').disabled = !pending;
  $('repeat').hidden = !game.lastBet;
  $('repeat').disabled = game.lastBet > game.balance;
  $('all').disabled = n === Math.floor(game.balance);
  $('clear').disabled = !amount.value;
  $('undo').disabled = !historyBets.length;
  for (const chip of chips.children) chip.disabled = pending + Number(chip.value) > game.balance;
  $('betHint').classList.toggle('bad', invalid);
  $('betHint').textContent = invalid ? '请输入 1 到 ' + format(Math.floor(game.balance)) + ' 之间的整数' :
    '点击筹码或拖到牌桌，也可以直接输入金额';
}

function setBet(n) {
  if (game.phase !== 'betting' || n > game.balance) return;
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
    drag.ghost.style.setProperty('--color', getComputedStyle(drag.chip).getPropertyValue('--color'));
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
    game.act(button.dataset.action);
    render();
  };
}

const suits = { '♥': '红心', '♦': '方块', '♣': '梅花', '♠': '黑桃' };
const seen = new WeakSet();
function cardHTML(card) {
  if (!card) return '<div class="card back" role="img" aria-label="暗牌"></div>';
  const { rank, suit } = card;
  const corner = '<i>' + rank + '<br>' + suit + '</i>';
  const css = ('♥♦'.includes(suit) ? ' red' : '') + (seen.has(card) ? '' : ' new');
  seen.add(card);
  return '<div class="card' + css + '" role="img" aria-label="' + suits[suit] + rank + '">' +
    corner + '<span>' + suit + '</span>' + corner + '</div>';
}

function handHTML(label, cards, active, info = '') {
  const { soft, total } = score(cards.filter(Boolean));
  const points = soft && total < 21 ? (total - 10) + ' / ' + total : total;
  return '<div class="hand' + (active ? ' active' : '') + '">' +
    '<div class="caption">' + label + '<b>' + points + '</b></div>' +
    '<div class="cards" style="--n:' + cards.length + '">' + cards.map(cardHTML).join('') +
    '</div>' + (info ? '<div class="outcome">' + info + '</div>' : '') + '</div>';
}

function render() {
  clearTimeout(timer);
  showStats();
  const { phase, hands, dealer, index, balance, insurance, insuranceNet, lastBet, net } = game;
  const done = phase === 'done', revealed = done || phase === 'dealer';
  const multi = hands.length > 1;
  $('dealer').innerHTML = handHTML('庄家', revealed ? dealer : [dealer[0], null], false);
  $('player').className = multi ? 'multi' : '';
  $('player').innerHTML = hands.map((h, i) => {
    const active = phase === 'playing' && index === i;
    let info = '';
    if (multi) info = done ? h.result + ' ' + signed(h.net) :
      (score(h.cards).total > 21 ? '爆牌' : '下注 ' + format(h.bet));
    return handHTML(multi ? '第 ' + (i + 1) + ' 手' : '你的牌', h.cards, active, info);
  }).join('');
  $('insurance').hidden = phase !== 'insurance';
  $('actions').hidden = phase !== 'playing';
  $('result').hidden = !done;
  for (const b of actions) b.disabled = !game.can(b.dataset.action);
  const turn = $('turn');
  turn.className = '';
  if (phase === 'insurance') {
    turn.innerHTML = '庄家明牌是 A，要买保险吗？<small>若庄家天生 21 点，保险赔 2:1</small>';
    $('insurance').lastElementChild.textContent = '买保险 ' + format(lastBet / 2);
  } else if (phase === 'playing') {
    turn.textContent = multi ? '轮到第 ' + (index + 1) + ' 手' : '轮到你了';
    if (insurance) turn.innerHTML += '<small>保险 ' + signed(insuranceNet) + '</small>';
  } else if (phase === 'dealer') {
    turn.textContent = score(dealer).total > 21 ? '庄家爆牌' : '庄家亮牌';
    timer = setTimeout(() => { game.dealerStep(); render(); }, 540);
  } else {
    const lost = balance < 1;
    const description = multi ? '本局合计' :
      (score(dealer).total > 21 && hands[0].result === '赢' ? '庄家爆牌，你赢了' : hands[0].result);
    turn.textContent = description + '　' + signed(net);
    turn.className = net > 0 ? 'positive' : net < 0 ? 'negative' : '';
    if (insurance) turn.innerHTML += '<small>含保险 ' + signed(insuranceNet) + '</small>';
    if (lost) turn.innerHTML += '<small>可用筹码不足 1 枚，请重新设置本金。</small>';
    $('next').hidden = lost;
    $('again').hidden = !lost && lastBet > balance;
    $('again').textContent = lost ? '重新开始' : '再押 ' + format(lastBet);
  }
}
