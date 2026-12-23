import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, keepWhole, openPack, parsePack, searchBook, type BookPack } from './book.ts';

// made-up content: the real pack is never in the repository in the clear
const pack: BookPack = {
  v: 1, built: 'test',
  chapters: [{ n: 14, t: 'Mâncare', en: 'Food', pages: '1-2', sections: [{ i: 9, t: 'Proteine', en: 'Protein', page: '1', items: [
    { k: 'p', t: 'La fiecare masă, o sursă slabă.' }, { k: 't', t: 'Tabel', rows: [['A', 'B'], ['ouă', 'două']] }, { k: 'n', t: 'Vezi în plan.', to: 'plan' }] }] }],
};

async function sealed(code: string, iterations = 1000): Promise<ArrayBuffer> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(pack))));
  const out = new Uint8Array(36 + body.length);
  out.set(new TextEncoder().encode('RBK1'));
  new DataView(out.buffer).setUint32(4, iterations);
  out.set(salt, 8); out.set(iv, 24); out.set(body, 36);
  return out.buffer;
}

test('the pack opens with its code, however it is typed, and only with it', async () => {
  const file = await sealed('ABCDEFGH23456789');
  assert.deepEqual(await openPack(file, ' abcd-efgh 2345-6789'), pack);
  await assert.rejects(openPack(file, 'ABCD-EFGH-2345-6788'), /Codul nu se potrivește/);
  await assert.rejects(openPack(new ArrayBuffer(10), 'ABCD'), /lipsește/);
  assert.equal(cleanCode('ab-cd 12'), 'ABCD12');
});

test('a damaged pack is refused, what is not for this app is dropped, a section keeps its place in the book', () => {
  assert.throws(() => parsePack({ v: 2 }));
  assert.throws(() => parsePack(null));
  const section = { t: 's', en: 'e', page: '1', items: [{ k: 'x', t: 'x' }, { k: 'p', t: 'y' }] };
  const p = parsePack({ v: 1, built: 'x', chapters: [{ n: 1, t: 'a', en: 'b', pages: '1', sections: [section, { ...section, i: 7 }] }], programs: [{ n: 1 }] });
  assert.deepEqual(p.chapters[0]?.sections.map((s) => s.i), [0, 7]);
  assert.deepEqual(p.chapters[0]?.sections[0]?.items, [{ k: 'p', t: 'y' }]);
  assert.ok(!('programs' in p));
});

test('search ignores diacritics, needs every word, and reads the tables too', () => {
  assert.deepEqual([searchBook(pack, 'proteine')[0]?.chapter, searchBook(pack, 'proteine')[0]?.section], [14, 9]);
  assert.equal(searchBook(pack, 'sursa masa')[0]?.text, 'La fiecare masă, o sursă slabă.');
  assert.equal(searchBook(pack, 'oua doua').length, 1);
  assert.equal(searchBook(pack, 'sursa zebra').length, 0);
  assert.deepEqual(searchBook(pack, ' a '), []);
});

test('ranges and sets × reps stay on one line in a cell; thousands may break', () => {
  assert.equal(keepWhole('Helcometru 4 × 10–12, 3 × 8'), 'Helcometru <span class="nb">4 × 10–12</span>, <span class="nb">3 × 8</span>');
  assert.equal(keepWhole('0,5–1%'), '<span class="nb">0,5–1%</span>');
  assert.equal(keepWhole('+5–10% pe lună'), '+<span class="nb">5–10%</span> pe lună');
  assert.equal(keepWhole('3.150–3.300'), '3.150–3.300');
  assert.equal(keepWhole('1.000 m'), '1.000 m');
});
