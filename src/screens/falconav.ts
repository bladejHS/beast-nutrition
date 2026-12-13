/* The bottom bar of the board (2026-12-13): Acasă, Plan alimentar, a round green + in the middle, Rapoarte, Setări.
   Flat and black, filled icons, the open tab in green with a line under it that slides from tab to tab. Built once,
   outside #app, with the same calls the earlier dock took, so main.ts drives it the same way. */

export interface NavItem { key: string; label: string; icon: string }
interface NavLive { kcal: number; perfect: boolean; trend: number | null; soon: boolean }

export function makeFalcoNav(items: NavItem[]) {
  const nav = document.createElement('nav');
  nav.className = 'fz-nav';
  nav.setAttribute('aria-label', 'Secțiuni');
  const btn = (it: NavItem) => `<button class="fz-nb" data-tab="${it.key}" data-k="${it.key}"><svg viewBox="0 0 24 24" aria-hidden="true">${it.icon}</svg><span>${it.label}</span></button>`;
  // with five tabs the + sits after the second, so the three on the right are the reading places
  const half = Math.floor(items.length / 2);
  nav.innerHTML = `${items.slice(0, half).map(btn).join('')}<button class="fz-plus" data-add="0" aria-label="Adaugă mâncare"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>${items.slice(half).map(btn).join('')}<i class="fz-ind" aria-hidden="true"></i>`;
  document.body.appendChild(nav);
  const ind = nav.querySelector<HTMLElement>('.fz-ind')!;
  const plus = nav.querySelector<HTMLElement>('.fz-plus')!;
  let keys: string[] = items.map((i) => i.key);
  let at = -1;

  const place = () => {
    const b = at >= 0 ? nav.querySelector<HTMLElement>(`.fz-nb[data-k="${keys[at]}"]`) : null;
    if (!b) { ind.style.opacity = '0'; return; }
    const r = b.getBoundingClientRect(), n = nav.getBoundingClientRect();
    ind.style.opacity = '1';
    ind.style.width = `${Math.round(r.width * 0.62)}px`;
    ind.style.transform = `translateX(${(r.left - n.left + r.width * 0.19).toFixed(1)}px)`;
  };
  addEventListener('resize', place);

  return {
    set(i: number) {
      at = i;
      nav.querySelectorAll<HTMLElement>('.fz-nb').forEach((b) => { const on = b.dataset['k'] === keys[i]; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      requestAnimationFrame(place);
    },
    show(k: string[]) {
      keys = k;
      nav.querySelectorAll<HTMLElement>('.fz-nb').forEach((b) => { b.hidden = !k.includes(b.dataset['k'] ?? ''); });
      nav.classList.add('ready');
    },
    hide() { nav.classList.remove('ready'); },
    live(d: NavLive) { plus.classList.toggle('full', d.kcal >= 0.95); },
    pulse(kind: 'add' | 'gold' | 'weigh') {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const el = kind === 'add' ? plus : nav.querySelector<HTMLElement>(`.fz-nb[data-k="${kind === 'weigh' ? 'corp' : 'azi'}"]`);
      if (!el) return;
      el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
    },
    tilt(_v: number | null) { /* the flat bar has no sheen to follow the phone */ },
    addTo(i: number) { plus.dataset['add'] = String(i); },
  };
}
