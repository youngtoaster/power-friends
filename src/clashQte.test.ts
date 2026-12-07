import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASH_DURATION_SEC,
  CLASH_TIMEOUT_ZORD_DAMAGE,
  CLASH_TRIGGER_HP,
  CLASH_WIN_BOSS_DAMAGE,
  CLASH_WRONG_ZORD_DAMAGE,
  ClashActionResult,
  WORD_PUZZLES,
  answerMathClash,
  backspaceWordSlot,
  computeClashBossHit,
  createClashQteState,
  generateMathQuestion,
  generateWordChallenge,
  pickWordLetterByChar,
  pickWordTile,
  removeWordSlot,
  shouldTriggerClashOnContact,
  tickClashQte,
} from './clashQte';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Math Monster QTE', () => {
  it('generates valid kids math questions with 4 unique positive choices including the answer', () => {
    const rng = mulberry32(42);
    let sawAdd = false;
    let sawSub = false;
    for (let i = 0; i < 60; i++) {
      const q = generateMathQuestion(rng);
      if (q.operator === '+') sawAdd = true;
      if (q.operator === '-') sawSub = true;
      const expected = q.operator === '+' ? q.catCount + q.monsterCount : q.catCount - q.monsterCount;
      assert.equal(q.answer, expected);
      assert.ok(q.answer >= 1, 'answer must be positive');
      assert.equal(q.choices.length, 4, 'must have 4 multiple-choice answers');
      assert.equal(new Set(q.choices).size, 4, 'all 4 choices must be unique');
      assert.ok(q.choices.includes(q.answer), 'choices must contain exact answer');
      for (const c of q.choices) assert.ok(c >= 1, 'all choices positive');
    }
    assert.ok(sawAdd && sawSub, 'should produce both addition and subtraction questions');
  });

  it('damages Mega Zord on wrong math answer but keeps QTE active until right', () => {
    const rng = mulberry32(7);
    const state = createClashQteState('math', 101, 'GIANT MATH MONSTER', rng);
    assert.equal(state.timeRemaining, CLASH_DURATION_SEC);
    assert.equal(state.status, 'active');

    const wrongChoice = state.math!.choices.find((c) => c !== state.math!.answer)!;
    const wrongRes = answerMathClash(state, wrongChoice);
    assert.equal(wrongRes.outcome, 'wrong');
    assert.equal(wrongRes.zordDamage, CLASH_WRONG_ZORD_DAMAGE);
    assert.equal(wrongRes.bossDamage, 0);
    assert.equal(state.status, 'active', 'QTE must keep running after wrong answer');
    assert.equal(state.wrongCount, 1);

    const winRes = answerMathClash(state, state.math!.answer);
    assert.equal(winRes.outcome, 'win');
    assert.equal(winRes.bossDamage, CLASH_WIN_BOSS_DAMAGE);
    assert.equal(winRes.zordDamage, 0);
    assert.equal(state.status, 'won');
  });

  it('deals heavy timeout damage to Mega Zord when 60-second timer expires', () => {
    const rng = mulberry32(99);
    const state = createClashQteState('math', 102, 'GIANT MATH MONSTER', rng);
    const midRes = tickClashQte(state, 30);
    assert.equal(midRes.outcome, 'none');
    assert.equal(state.timeRemaining, 30);
    assert.equal(state.status, 'active');

    const endRes = tickClashQte(state, 31);
    assert.equal(endRes.outcome, 'timeout');
    assert.equal(endRes.zordDamage, CLASH_TIMEOUT_ZORD_DAMAGE);
    assert.ok(endRes.zordDamage > CLASH_WRONG_ZORD_DAMAGE * 3, 'timeout hit should be much bigger than wrong hit');
    assert.equal(state.status, 'lost');
    assert.equal(state.timeRemaining, 0);
  });
});

describe('Word Monster QTE', () => {
  it('provides illustrated kid puzzles with clickable letter tiles containing every needed letter', () => {
    assert.ok(WORD_PUZZLES.length >= 12);
    const rng = mulberry32(123);
    for (let i = 0; i < 20; i++) {
      const ch = generateWordChallenge(rng);
      assert.ok(ch.svg.includes('<svg'));
      assert.equal(ch.slots.length, ch.word.length);
      const bank = ch.tiles.map((t) => t.letter);
      for (const letter of ch.word.split('')) {
        const idx = bank.indexOf(letter);
        assert.ok(idx !== -1, `missing letter ${letter} for ${ch.word}`);
        bank.splice(idx, 1);
      }
    }
  });

  it('allows clicking tiles into slots, removing slots, retrying after wrong word, and winning on exact spelling', () => {
    const rng = mulberry32(55);
    const state = createClashQteState('word', 201, 'GIANT WORD MONSTER', rng);
    const word = state.word!.word;

    // Place first tile then remove it
    const firstTileId = state.word!.tiles[0].id;
    const p1 = pickWordTile(state, firstTileId);
    assert.equal(p1.outcome, 'placed');
    assert.equal(state.word!.slots[0], firstTileId);
    const r1 = removeWordSlot(state, 0);
    assert.equal(r1.outcome, 'removed');
    assert.equal(state.word!.slots[0], null);
    assert.equal(state.word!.tiles[0].used, false);

    // Deliberately spell a wrong word using reverse/wrong tiles
    const reversed = word.split('').reverse().join('');
    const decoyTile = state.word!.tiles.find((t) => !word.includes(t.letter));
    let wrongResult = { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
    if (decoyTile) {
      pickWordTile(state, decoyTile.id);
      for (let i = 1; i < word.length; i++) {
        const nextUnused = state.word!.tiles.find((t) => !t.used)!;
        wrongResult = pickWordTile(state, nextUnused.id);
      }
    } else {
      for (const ch of reversed) {
        wrongResult = pickWordLetterByChar(state, ch);
      }
    }
    assert.equal(wrongResult.outcome, 'wrong');
    assert.equal(wrongResult.zordDamage, CLASH_WRONG_ZORD_DAMAGE);
    assert.equal(state.status, 'active', 'must stay active after wrong spelling');
    assert.ok(state.word!.slots.every((s) => s === null), 'slots reset for retry');

    // Test keyboard letter + backspace
    pickWordLetterByChar(state, word[0]);
    assert.notEqual(state.word!.slots[0], null);
    backspaceWordSlot(state);
    assert.equal(state.word!.slots[0], null);

    // Spell the exact target word
    let finalRes: ClashActionResult = { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
    for (const ch of word) {
      finalRes = pickWordLetterByChar(state, ch);
    }
    assert.equal(finalRes.outcome, 'win');
    assert.equal(finalRes.bossDamage, CLASH_WIN_BOSS_DAMAGE);
    assert.equal(finalRes.destroysBoss, true);
    assert.equal(state.status, 'won');
  });
});

describe('10-HP Timed Event Gating & Outcomes', () => {
  it('deals normal damage above 10 HP without triggering timed event', () => {
    assert.equal(CLASH_TRIGGER_HP, 10);
    const hit1 = computeClashBossHit(600, 120);
    assert.equal(hit1.nextHp, 480);
    assert.equal(hit1.actualDamage, 120);
    assert.equal(hit1.shouldTriggerClash, false);
    assert.equal(hit1.justReachedThreshold, false);

    assert.equal(shouldTriggerClashOnContact(480, 0), false);
    assert.equal(shouldTriggerClashOnContact(11, 0), false);
  });

  it('clamps HP at exactly 10 HP and triggers timed event when crossing threshold', () => {
    const crossing = computeClashBossHit(45, 120);
    assert.equal(crossing.nextHp, 10);
    assert.equal(crossing.actualDamage, 35);
    assert.equal(crossing.shouldTriggerClash, true);
    assert.equal(crossing.justReachedThreshold, true);

    const alreadyAtTen = computeClashBossHit(10, 90);
    assert.equal(alreadyAtTen.nextHp, 10);
    assert.equal(alreadyAtTen.actualDamage, 0);
    assert.equal(alreadyAtTen.shouldTriggerClash, true);
    assert.equal(alreadyAtTen.justReachedThreshold, false);

    assert.equal(shouldTriggerClashOnContact(10, 0), true);
    assert.equal(shouldTriggerClashOnContact(10, 1.5), false);
  });

  it('marks winning as boss destruction and timeout loss as Mega Zord breakaway', () => {
    const rng = mulberry32(314);
    const winState = createClashQteState('math', 301, 'GIANT MATH MONSTER', rng);
    const winRes = answerMathClash(winState, winState.math!.answer);
    assert.equal(winRes.destroysBoss, true);

    const loseState = createClashQteState('word', 302, 'GIANT WORD MONSTER', rng);
    const loseRes = tickClashQte(loseState, CLASH_DURATION_SEC + 1);
    assert.equal(loseRes.outcome, 'timeout');
    assert.equal(loseRes.breaksMegaZord, true);
    assert.equal(loseRes.zordDamage, CLASH_TIMEOUT_ZORD_DAMAGE);
  });
});
