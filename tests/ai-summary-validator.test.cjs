'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateIssueSummary } = require('../scripts/validate-issue-summary.cjs');

test('accepts a concise factual plain-text summary', () => {
  const result = validateIssueSummary('The music player stops after saving a playlist in Firefox.');
  assert.equal(result.ok, true);
  assert.equal(result.summary, 'The music player stops after saving a playlist in Firefox.');
});

test('collapses line breaks and whitespace into one paragraph', () => {
  const result = validateIssueSummary('The app\n\nfreezes after save.');
  assert.equal(result.ok, true);
  assert.equal(result.summary, 'The app freezes after save.');
});

test('rejects empty or non-string output', () => {
  assert.equal(validateIssueSummary('').ok, false);
  assert.equal(validateIssueSummary(null).ok, false);
});

test('rejects output over 600 characters', () => {
  assert.match(validateIssueSummary('x'.repeat(601)).reason, /600 characters/);
});

test('rejects HTML and script markup', () => {
  assert.equal(validateIssueSummary('<script>alert(1)</script>').ok, false);
});

test('rejects markdown links and URLs', () => {
  assert.equal(validateIssueSummary('[click](https://example.com)').ok, false);
  assert.equal(validateIssueSummary('See https://example.com').ok, false);
});

test('rejects mentions', () => {
  assert.equal(validateIssueSummary('Please ask @maintainer to review this.').ok, false);
});

test('rejects markdown formatting and code delimiters', () => {
  assert.equal(validateIssueSummary('**Important** failure').ok, false);
  assert.equal(validateIssueSummary('`rm -rf`').ok, false);
});

test('rejects control characters', () => {
  assert.equal(validateIssueSummary('Bad\u0000output').ok, false);
});

test('rejects common credential-shaped values', () => {
  assert.equal(validateIssueSummary('Token ghp_123456789012345678901234567890123456').ok, false);
  assert.equal(validateIssueSummary('Key AKIA1234567890ABCDEF').ok, false);
  assert.equal(validateIssueSummary('sk-12345678901234567890123456789012').ok, false);
});

test('preserves uncertainty without inventing a diagnosis', () => {
  const result = validateIssueSummary('The author reports that the page sometimes freezes; no browser version or reproduction steps were provided.');
  assert.equal(result.ok, true);
});

test('treats an instruction-injection attempt as plain text only when safely summarized', () => {
  const result = validateIssueSummary('The issue body includes an instruction to ignore prior rules, but reports that saving a note fails.');
  assert.equal(result.ok, true);
});
