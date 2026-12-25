/** The drawings of the dishes: what a thing is decides its form, not any word that happens to be in its name. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foodArt } from './foodart.ts';

const alike = (a: string, b: string) => foodArt(a, []) === foodArt(b, []);

test('a dish is drawn as what it is (2026-12-25)', () => {
  // "rucola" ends in "cola"
  assert.ok(alike('Wrap cu somon afumat și rucola', 'Burrito cu fasole'));
  assert.ok(alike('Pita cu pui și hummus', 'Wrap'));
  assert.ok(alike('Shake de whey cu banană și ovăz', 'Smoothie'));
  assert.ok(alike('Sandviș cu ton și castraveți', 'Hamburger'));
  assert.ok(alike('Clătită (crêpe)', 'French toast'));
  assert.ok(!alike('Ovăz cu whey și fructe', 'Whey (proteină din zer)'));
  assert.ok(!alike('Pâine cu unt de arahide, banană și whey', 'Whey (proteină din zer)'));
  assert.ok(!alike('Tortilla', 'Tort de ciocolată'));
});

test('English names the thing last, Romanian first', () => {
  assert.ok(alike('Orange juice', 'Suc de portocale'));
  assert.ok(alike('Protein pancakes', 'Clătite cu whey'));
  assert.ok(!alike('Ham with natural juices', 'Suc de mere'));
  assert.ok(!alike('Milk chocolate', 'Lapte de migdale'));
});

test('a plate shows its own foods, a Romanian name with the first of them', () => {
  const plate = (name: string, parts: string[] = []) => foodArt(name, parts).replace(/<defs>.*<\/defs>/, '');
  assert.notEqual(plate('Varză roșie'), plate('Roșii'));
  assert.ok(plate('Pui cu legume', ['Piept de pui', 'Broccoli', 'Ulei de măsline']).length > plate('Piept de pui').length);
  assert.match(plate('Oțet'), />O<\/text>/);
});
