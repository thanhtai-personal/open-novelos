import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLandingParallaxOffset } from './landing-parallax.mjs';

test('landing parallax moves more slowly than page content in either direction', () => {
  assert.equal(calculateLandingParallaxOffset(200), -28);
  assert.equal(calculateLandingParallaxOffset(-200), 28);
});

test('landing parallax clamps movement to avoid exposing image edges', () => {
  assert.equal(calculateLandingParallaxOffset(-2_000), 80);
  assert.equal(calculateLandingParallaxOffset(2_000), -80);
});

test('landing parallax handles invalid measurements without injecting NaN into styles', () => {
  assert.equal(calculateLandingParallaxOffset(Number.NaN), 0);
});
