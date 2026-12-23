/* The supplements by how much they are worth (Muscle Ladder ch. 14, three tiers), with the doses worked out for the
   user's weight, training hour and week. Pure. */
import { CAFFEINE_DAY_MAX, caffeineMg } from './evidence.ts';

export interface TierItem { name: string; dose: string; note: string }
export interface Tier { n: 1 | 2 | 3; title: string; items: TierItem[] }

const back = (time: string, min: number) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const t = (((h * 60 + m - min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export interface TierIn {
  kg: number;
  /** The training hour today, '' on a day without training. */
  train: string;
  /** Protein still missing today, g. */
  proteinLeft: number;
  /** Days with oily fish this week. */
  fishDays: number;
}

export function tiers(x: TierIn): Tier[] {
  const mg = caffeineMg(x.kg);
  return [
    { n: 1, title: 'Merită pentru aproape oricine', items: [
      { name: 'Pudră proteică', dose: x.proteinLeft >= 20 ? `Azi îți mai lipsesc ${Math.round(x.proteinLeft)} g de proteine: ${x.proteinLeft > 45 ? 'până la două măsuri' : 'o măsură'}` : 'Azi nu ai nevoie: proteina zilei e aproape atinsă', note: 'Zer pentru majoritatea; soia, mazăre sau orez dacă ții post sau nu suporți lactatele.' },
      { name: 'Creatină monohidrat', dose: '3–5 g pe zi, la orice oră', note: 'Fără pauze. Încărcarea cu 20 g pe zi e opțională: în circa o lună ajungi la același nivel.' },
      { name: 'Cafeină', dose: x.train ? `Cel mult ${mg} mg, pe la ${back(x.train, 60)}` : `Cel mult ${mg} mg, doar în zilele cu antrenament greu`, note: `Studiile folosesc 3–6 mg pe kg, cu maximum ${CAFFEINE_DAY_MAX} mg pe zi. Zi de zi mai puțin: își pierde efectul și strică somnul.` },
    ] },
    { n: 2, title: 'Doar dacă îți lipsește ceva', items: [
      { name: 'Ulei de pește', dose: x.fishDays > 0 ? `Nu acum: ai pește gras în ${x.fishDays === 1 ? 'o zi' : `${x.fishDays} zile`} săptămâna asta` : '1–2 g de EPA + DHA pe zi, cât timp nu mănânci pește gras', note: 'Cu 1–2 mese de pește gras pe săptămână nu mai ai nevoie. Pentru vegani, ulei de alge.' },
      { name: 'Multivitamine', dose: 'O tabletă pe zi, doar pentru o lipsă reală', note: 'Dacă tai lactatele, cerealele sau carnea. Nu repară o dietă proastă; vezi întâi Micronutrienți.' },
    ] },
    { n: 3, title: 'Promițătoare, cu efect mic', items: [
      { name: 'L-citrulină', dose: x.train ? `6 g, pe la ${back(x.train, 90)}` : '6 g cu 90 de minute înainte de antrenament', note: 'Câteva repetări în plus în unele studii.' },
      { name: 'Melatonină', dose: '3–5 mg, cu 15 minute până la 2 ore înainte de somn', note: 'Efect mic; utilă la decalaj orar și când dormi după tura de noapte. Întreabă medicul dacă iei alte medicamente.' },
    ] },
  ];
}
