import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLocationProximityScore,
  computeTemporalProximityScore,
  computeWeightedMatchScore,
  generateHandoverCode,
  sanitizePublicText,
  validateReportInput,
} from './matchingMath';

test('location proximity scores same zone highest while keeping connected cross-location hubs viable', () => {
  const exact = computeLocationProximityScore('Main Science Library', 'Main Science Library');
  assert.equal(exact.score, 100);

  const sameZone = computeLocationProximityScore('Science Library 2F reading room', 'Main Library oak study');
  assert.ok(sameZone.score >= 90);

  const crossHub = computeLocationProximityScore('North Commons Courtyard & Cafe', 'Main Science Library');
  assert.ok(crossHub.score >= 70 && crossHub.score < 92);

  const distant = computeLocationProximityScore('Engineering Quad & Lecture Hall', 'Central Transit Hub');
  assert.ok(distant.score >= 50 && distant.score < crossHub.score);
});

test('temporal proximity rewards found-after-lost and penalizes found-before-lost', () => {
  const closeAfter = computeTemporalProximityScore('2026-12-09T10:00:00Z', '2026-12-09T13:00:00Z');
  assert.ok(closeAfter.score >= 90);
  assert.equal(closeAfter.deltaHours, 3);

  const implausibleBefore = computeTemporalProximityScore('2026-12-09T18:00:00Z', '2026-12-08T10:00:00Z');
  assert.ok(implausibleBefore.score <= 35);
});

test('weighted match score surfaces strong visual/text matches even when found in a different location', () => {
  const crossLocationWithImages = computeWeightedMatchScore({
    visualScore: 95,
    descriptionScore: 92,
    locationScore: 48,
    timeScore: 90,
    hasImages: true,
  });
  assert.equal(crossLocationWithImages, 87);

  const textOnly = computeWeightedMatchScore({
    visualScore: 0,
    descriptionScore: 85,
    locationScore: 50,
    timeScore: 90,
    hasImages: false,
  });
  assert.equal(textOnly, 78);
});

test('sanitizePublicText redacts emails, phone numbers, and long numeric IDs', () => {
  const result = sanitizePublicText(
    'Left near library. Call 415-555-0192 or email alex.chen@university.edu, student ID 987654321.'
  );
  assert.equal(result.redactedCount, 3);
  assert.ok(!result.sanitized.includes('415-555-0192'));
  assert.ok(!result.sanitized.includes('alex.chen@university.edu'));
  assert.ok(!result.sanitized.includes('987654321'));
});

test('validateReportInput enforces title, description, and private verification fields', () => {
  const invalidErrors = validateReportInput({
    type: 'lost',
    title: 'Hi',
    category: 'Electronics',
    publicDescription: 'short',
    locationArea: 'A',
    occurredAt: 'not-a-date',
    privateDetails: '',
    verificationQuestions: [],
    expectedAnswers: [],
  });
  assert.ok(invalidErrors.length >= 5);

  const validErrors = validateReportInput({
    type: 'found',
    title: 'Silver 14-inch Laptop in Charcoal Sleeve',
    category: 'Electronics',
    publicDescription: 'Found on oak desk near west window with brass corner sticker.',
    locationArea: 'Main Science Library',
    occurredAt: '2026-12-09T14:30',
    privateDetails: 'Wallpaper shows alpine ridge; asset tag ends in 4821.',
    verificationQuestions: ['What is visible on the lock screen wallpaper?'],
    expectedAnswers: ['Alpine mountain ridge'],
  });
  assert.equal(validErrors.length, 0);
});

test('generateHandoverCode formats deterministic FND-XXXX code', () => {
  const code = generateHandoverCode('claim-123');
  assert.match(code, /^FND-[A-Z2-9]{4}$/);
});
