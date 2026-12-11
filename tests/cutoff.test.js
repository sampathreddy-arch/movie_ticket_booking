const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isBookingOpen } = require('../utils/seats');

test('server cutoff is exclusive to the millisecond', () => {
  const show = { status: 'scheduled', showTime: new Date('2030-06-01T12:00:00Z') };
  const boundary = Date.parse('2030-06-01T11:45:00Z');
  assert.equal(isBookingOpen(show, new Date(boundary - 1)), true);
  assert.equal(isBookingOpen(show, new Date(boundary)), false);
  assert.equal(isBookingOpen(show, new Date(boundary + 1)), false);
});
