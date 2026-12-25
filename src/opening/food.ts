/* What lies in the bowl, traced on the picture: each piece is cut from it along its outline and falls back in its place. */
import { AT, type Spot } from './film.ts';

const TRACED = {
  quinoa: '597,966 610,957 628,949 640,941 655,939 668,943 680,939 697,934 712,943 730,947 745,945 754,954 763,970 765,984 777,993 792,999 797,1014 805,1030 805,1050 803,1070 800,1086 790,1101 778,1116 767,1129 753,1141 735,1153 716,1165 704,1150 720,1125 730,1095 731,1072 727,1058 717,1052 711,1037 702,1027 690,1034 678,1030 662,1019 645,1019 626,1026 634,1011 636,999 625,989 608,980',
  slice3: '637,896 650,896 664,903 676,916 682,932 682,945 672,952 655,950 650,935 647,915',
  slice2: '566,891 574,881 588,876 604,875 620,879 634,890 645,905 650,922 650,940 643,950 628,956 616,945 610,925 600,908 585,899 570,899',
  leaf1: '448,905 452,890 462,878 478,869 497,865 515,867 527,876 526,884 512,892 500,900 488,910 478,922 470,932 458,934 452,922',
  slice1: '486,926 490,909 502,895 520,886 538,884 552,889 558,900 556,925 545,948 520,955 500,948 488,940',
  slice4: '556,900 572,898 588,902 602,912 612,926 618,942 618,957 606,968 594,972 580,966 562,954 552,948 548,930 550,912',
  leaf2: '499,955 501,940 508,925 520,911 536,900 552,893 564,891 566,900 560,914 552,928 546,943 538,951 522,953 508,957',
  greens: '277,938 268,952 270,966 280,980 292,984 306,990 322,1002 338,1016 352,1014 362,1020 374,1022 392,1004 406,993 425,988 444,973 469,963 480,957 476,940 488,938 495,929 484,918 470,914 455,905 440,900 438,882 424,868 412,866 410,880 398,878 388,882 374,890 366,898 350,894 352,880 343,874 332,878 322,896 334,902 340,912 330,922 312,928 310,908 300,905 296,918 286,930',
  seeds: '370,1178 387,1170 406,1158 425,1148 447,1133 469,1118 490,1104 506,1090 523,1086 540,1076 547,1082 531,1096 518,1112 511,1128 512,1142 518,1158 529,1174 542,1187 557,1198 562,1203 530,1206 500,1207 460,1204 420,1199 390,1195 360,1190 333,1183 308,1174 293,1160 303,1149 314,1137 330,1151 346,1167 357,1176',
  salmon: '293,1112 300,1098 313,1083 325,1070 340,1052 355,1040 371,1026 380,1016 392,1005 406,994 425,989 433,983 444,974 469,964 497,958 522,952 541,948 556,951 570,960 589,971 608,981 626,990 636,1000 634,1011 624,1025 606,1039 586,1050 564,1063 542,1076 523,1088 506,1092 490,1106 469,1120 447,1135 425,1150 406,1160 387,1172 369,1180 357,1178 346,1169 330,1153 314,1139 302,1130 294,1122',
  avocado: '511,1140 510,1128 517,1112 530,1097 545,1084 565,1070 590,1053 612,1040 635,1029 655,1020 663,1020 672,1027 683,1037 694,1031 701,1028 706,1032 713,1045 717,1057 723,1055 728,1061 732,1075 731,1092 727,1108 719,1126 706,1145 690,1161 671,1175 650,1185 625,1194 600,1199 575,1201 556,1197 541,1187 528,1174 517,1158',
};
/** The edamame, one by one: middle, half length, half width, lean in degrees. */
const BEANS: [x: number, y: number, long: number, wide: number, lean: number][] = [
  [259, 982, 20, 14, -28], [269, 997, 11, 11, 0], [294, 997, 24, 13, 6], [236, 1012, 14, 14, 0], [274, 1016, 18, 12, 0], [249, 1028, 16, 12, 0], [313, 1021, 24, 14, 36], [274, 1042, 26, 16, -42], [246, 1052, 12, 14, 0], [224, 1047, 14, 20, -14], [315, 1051, 26, 15, 4], [352, 1032, 17, 14, -35], [292, 1076, 25, 16, 33], [230, 1086, 15, 23, 3], [256, 1072, 15, 12, 0], [265, 1092, 20, 11, -12], [251, 1119, 16, 20, -20], [283, 1110, 18, 15, -36], [286, 1144, 25, 15, 6],
];

export interface Fall {
  outline: Spot[];
  /** A clump out of the grains: only what is inside this outline too. */
  within?: Spot[];
  /** Second of the landing, how long it falls, how far aside it starts, its turn in radians and how much nearer it is. */
  lands: number; takes: number; aside: number; turn: number; near: number;
  /** Leaves come down slowly and sway; the heavy ones shake the bowl. */
  floats?: boolean; heavy?: number;
  /** Loose grains: more of them lie under the salmon and the avocado, where the picture does not show them. */
  grain?: boolean;
}

const spots = (text: string): Spot[] => text.split(' ').map((pair) => { const [x = 0, y = 0] = pair.split(',').map(Number); return { x, y }; });

/** The same numbers every time: a film is not to fall differently from one day to the next. */
export function dice(seed: number) {
  let at = seed;
  return () => {
    at = (at + 0x6d2b79f5) | 0;
    const a = Math.imul(at ^ (at >>> 15), 1 | at), b = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
    return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
  };
}

export function inside(p: Spot, shape: Spot[]): boolean {
  let within = false;
  shape.forEach((a, i) => {
    const b = shape.at(i - 1);
    if (b && a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  });
  return within;
}

/** A heap of grains taken apart into clumps, close enough together to cover it whole again. */
function clumps(shape: Spot[], step: number, roll: () => number): Spot[][] {
  const xs = shape.map((p) => p.x), ys = shape.map((p) => p.y), found: Spot[][] = [];
  for (let row = 0, y = Math.min(...ys); y < Math.max(...ys) + step; y += step * 0.86, row++) for (let x = Math.min(...xs) + (row % 2) * step * 0.5; x < Math.max(...xs) + step; x += step) {
    const at = { x: x + (roll() - 0.5) * 8, y: y + (roll() - 0.5) * 8 };
    if (!inside(at, shape) && !Array.from({ length: 8 }, (_, i) => ({ x: at.x + step * 0.5 * Math.cos(i * 0.785), y: at.y + step * 0.5 * Math.sin(i * 0.785) })).some((p) => inside(p, shape))) continue;
    found.push(Array.from({ length: 11 }, (_, i) => { const r = step * (0.52 + roll() * 0.46), a = (i / 11) * 2 * Math.PI; return { x: at.x + r * Math.cos(a), y: at.y + r * Math.sin(a) }; }));
  }
  return found;
}

const bean = ([x, y, long, wide, lean]: (typeof BEANS)[number]): Spot[] => Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * 2 * Math.PI, r = (lean * Math.PI) / 180, u = long * Math.cos(a), v = wide * Math.sin(a);
  return { x: x + u * Math.cos(r) - v * Math.sin(r), y: y + u * Math.sin(r) + v * Math.cos(r) };
});

/** Every piece, from the one at the bottom of the bowl to the one on top. */
export function falls(): Fall[] {
  const roll = dice(41), quinoa = spots(TRACED.quinoa), seeds = spots(TRACED.seeds), t = AT.food;
  const pour = (shape: Spot[], step: number, from: number, long: number, aside: number): Fall[] => {
    return clumps(shape, step, roll).map((outline) => ({ outline, grain: true, within: shape, lands: from + roll() * long, takes: 0.3 + roll() * 0.1, aside: aside + (roll() - 0.5) * 120, turn: (roll() - 0.5) * 2.4, near: 0.1 + roll() * 0.3 }));
  };
  const one = (name: keyof typeof TRACED, lands: number, rest: Partial<Fall> = {}): Fall => ({ outline: spots(TRACED[name]), lands, takes: 0.36, aside: 0, turn: 0.6, near: 0.3, ...rest });
  return [
    ...pour(quinoa, 28, t + 0.12, 0.42, 90),
    one('slice3', t + 0.36, { aside: 220, turn: 1.1 }), one('slice2', t + 0.44, { aside: 200, turn: 1.0 }),
    one('leaf1', t + 0.62, { floats: true, takes: 0.6, aside: -60, turn: -0.9 }),
    one('slice1', t + 0.52, { aside: 180, turn: 0.9 }), one('slice4', t + 0.6, { aside: 160, turn: 0.9 }),
    one('leaf2', t + 0.74, { floats: true, takes: 0.62, aside: 90, turn: 0.8 }),
    one('greens', t + 0.68, { floats: true, takes: 0.62, aside: -110, turn: -0.5 }),
    ...BEANS.map((b, i) => ({ outline: bean(b), lands: t + 0.2 + ((i * 7) % 19) * 0.03, takes: 0.34, aside: -140 - roll() * 110, turn: (roll() - 0.5) * 5, near: 0.2 + roll() * 0.3 })),
    ...pour(seeds, 26, t + 0.56, 0.2, 0),
    one('salmon', AT.salmon, { takes: 0.4, aside: -50, turn: -0.42, near: 0.55, heavy: 1 }),
    one('avocado', AT.avocado, { takes: 0.4, aside: 70, turn: 0.75, near: 0.5, heavy: 0.6 }),
  ];
}

/** Where the grains under the salmon and the avocado come to rest. */
export function bed(): { at: Spot; lands: number }[] {
  const roll = dice(17), top = [spots(TRACED.salmon), spots(TRACED.avocado)], found: { at: Spot; lands: number }[] = [];
  for (let y = 965; y < 1200; y += 17) for (let x = 290; x < 735; x += 20) {
    const at = { x: x + (roll() - 0.5) * 14, y: y + (roll() - 0.5) * 12 };
    if (top.some((shape) => inside(at, shape))) found.push({ at, lands: AT.food + 0.18 + roll() * 0.5 });
  }
  return found;
}
