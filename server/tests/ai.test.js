const test = require('node:test');
const assert = require('node:assert/strict');
const { detectSubject, fallbackTutor } = require('../services/ai');

test('detects subjects from question keywords', () => {
  assert.equal(detectSubject('Solve this algebra equation'), 'Mathematics');
  assert.equal(detectSubject('Explain photosynthesis'), 'Science');
  assert.equal(detectSubject('Why did the Roman empire fall?'), 'History');
  assert.equal(detectSubject('Help me with my essay grammar'), 'English');
});

test('solves simple linear equations step by step', () => {
  const { answer, subject } = fallbackTutor('Solve 2x + 5 = 17', 'Mathematics');
  assert.equal(subject, 'Mathematics');
  assert.match(answer, /x = 6/);
});

test('evaluates plain arithmetic expressions', () => {
  const { answer } = fallbackTutor('What is 48 * 12 / 8?', 'Mathematics');
  assert.match(answer, /Answer: 72/);
});

test('gives guided study steps for conceptual questions', () => {
  const { answer } = fallbackTutor('Explain photosynthesis in simple words', 'Science');
  assert.match(answer, /Try this/);
});
