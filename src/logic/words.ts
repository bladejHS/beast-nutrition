/* The words the logic and the screens build their sentences with. */

/** The word Romanian puts between a whole number and what it counts: 7 zile, 19 zile, 20 de zile, 101 zile. */
export const de = (n: number) => (n !== 0 && (n % 100 === 0 || Math.abs(n) % 100 > 19) ? 'de ' : '');

/** A name in the middle of a sentence: "Schimbă creveți cruzi". Short forms like MCT keep their capitals. */
export const midway = (name: string) => name.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());

/** A change with its sign. The sign is the one of the number on the screen: what rounds to zero has none. */
export function signed(v: number, digits = 1): string {
  const size = Math.round(Math.abs(v) * 10 ** digits) / 10 ** digits;
  return `${size === 0 ? '' : v > 0 ? '+' : '−'}${size.toLocaleString('ro-RO', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
