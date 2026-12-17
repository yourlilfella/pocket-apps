'use strict';

// Wagers are whole chips. Half chips from 3:2 payouts, insurance and surrender are exact.
const Blackjack = (() => {
  function denominations(bank) {
    const values = [1, 5, 10, 25, 50, 100];
    for (let scale = 100; scale <= bank; scale *= 10) {
      values.push(2 * scale, 5 * scale, 10 * scale);
    }
    const usable = values.filter(n => n <= Math.min(bank, Math.max(50, bank / 8)));
    return usable.slice(-5);
  }

  function newShoe() {
    const cards = [];
    for (let d = 0; d < 6; d++) {
      for (const suit of '♠♥♣♦') {
        for (const rank of 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ')) {
          cards.push({ rank, suit });
        }
      }
    }
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }

  function value(card) {
    return card.rank === 'A' ? 1 : Number(card.rank) || 10;
  }

  function score(cards) {
    const low = cards.reduce((sum, c) => sum + value(c), 0);
    const soft = low <= 11 && cards.some(c => c.rank === 'A');
    return { total: soft ? low + 10 : low, soft };
  }

  function hand(card, bet) {
    return { cards: [card], bet, result: '', net: 0 };
  }

  class Game {
    constructor(initial) {
      if (!Number.isSafeInteger(initial) || initial < 1 || initial > 999999999) throw RangeError();
      this.initial = this.balance = initial;
      this.shoe = [];
      this.round = this.lastBet = 0;
      this.prepare();
    }

    prepare() {
      if (this.phase && this.phase !== 'done') return;
      this.phase = 'betting';
      this.hands = [];
      this.dealer = [];
      this.index = 0;
      this.insurance = this.insuranceNet = this.net = 0;
    }

    get current() { return this.hands[this.index]; }
    get natural() {
      return this.hands.length === 1 && this.current.cards.length === 2 &&
        score(this.current.cards).total === 21;
    }
    get dealerNatural() {
      return this.dealer.length === 2 && score(this.dealer).total === 21;
    }
    get stake() {
      return this.hands.reduce((n, h) => n + h.bet, 0) + this.insurance;
    }

    deal(bet) {
      if (this.phase !== 'betting' || !Number.isInteger(bet) || bet < 1 || bet > this.balance) return;
      if (this.shoe.length < 78) this.shoe = newShoe();
      this.round++;
      this.lastBet = bet;
      this.balance -= bet;
      this.hands.push(hand(this.shoe.pop(), bet));
      this.dealer.push(this.shoe.pop());
      this.current.cards.push(this.shoe.pop());
      this.dealer.push(this.shoe.pop());
      if (this.dealer[0].rank === 'A' && this.balance >= bet / 2) {
        this.phase = 'insurance';
      } else {
        this.peek();
      }
    }

    peek() {
      this.phase = this.natural || this.dealerNatural ? 'dealer' : 'playing';
    }

    can(action) {
      if (this.phase === 'insurance') return action === 'insure' || action === 'decline';
      if (this.phase !== 'playing') return false;
      if (action === 'hit' || action === 'stand') return true;
      const { cards, bet } = this.current;
      if (cards.length !== 2) return false;
      if (action === 'surrender') return this.hands.length === 1;
      if (this.balance < bet) return false;
      if (action === 'double') return true;
      return action === 'split' && this.hands.length < 4 && value(cards[0]) === value(cards[1]);
    }

    act(action) {
      if (!this.can(action)) return;
      const h = this.current;
      if (this.phase === 'insurance') {
        if (action === 'insure') {
          this.insurance = h.bet / 2;
          this.balance -= this.insurance;
          this.insuranceNet = this.dealerNatural ? 2 * this.insurance : -this.insurance;
        }
        this.peek();
        return;
      }
      if (action === 'split') {
        this.balance -= h.bet;
        this.hands.splice(this.index + 1, 0, hand(h.cards.pop(), h.bet));
        h.cards.push(this.shoe.pop());
        if (h.cards[0].rank !== 'A' && score(h.cards).total < 21) return;
      } else if (action === 'hit' || action === 'double') {
        if (action === 'double') {
          this.balance -= h.bet;
          h.bet *= 2;
        }
        h.cards.push(this.shoe.pop());
        if (action === 'hit' && score(h.cards).total < 21) return;
      } else if (action === 'surrender') {
        h.result = '投降';
      }
      this.advance();
    }

    advance() {
      while (this.index + 1 < this.hands.length) {
        this.index++;
        const h = this.current;
        h.cards.push(this.shoe.pop());
        if (h.cards[0].rank !== 'A' && score(h.cards).total < 21) return;
      }
      this.phase = 'dealer';
    }

    dealerStep() {
      if (this.phase !== 'dealer') return;
      const dealer = score(this.dealer).total;
      if (dealer < 17 && !this.natural &&
          this.hands.some(h => !h.result && score(h.cards).total <= 21)) {
        this.dealer.push(this.shoe.pop());
        return;
      }
      for (const h of this.hands) {
        const player = score(h.cards).total;
        if (h.result === '投降') h.net = -h.bet / 2;
        else if (player > 21) { h.result = '爆牌'; h.net = -h.bet; }
        else if (this.dealerNatural) {
          h.result = this.natural ? '平局' : '庄家天生 21 点';
          h.net = this.natural ? 0 : -h.bet;
        } else if (this.natural) { h.result = '天生 21 点'; h.net = h.bet * 1.5; }
        else if (dealer > 21 || player > dealer) { h.result = '赢'; h.net = h.bet; }
        else if (player < dealer) { h.result = '输'; h.net = -h.bet; }
        else h.result = '平局';
      }
      this.net = this.hands.reduce((n, h) => n + h.net, this.insuranceNet);
      this.balance += this.stake + this.net;
      this.phase = 'done';
    }
  }
  return { Game, score, denominations };
})();
