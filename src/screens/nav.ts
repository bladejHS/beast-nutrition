/* The tabs, always in reach of the thumb, with the round + in the middle: food is what gets added all day. Built once,
   outside #app, so the capsule under the open tab can slide from one to the next. */
import { ic, type IconName } from './icons.ts';
import { still } from './motion.ts';

export interface NavItem { key: string; label: string; icon: IconName }

export function makeNav(items: NavItem[]) {
  const nav = document.createElement('nav');
  nav.className = 'nav';
  nav.setAttribute('aria-label', 'Secțiuni');
  const btn = (it: NavItem) => `<button data-tab="${it.key}" data-k="${it.key}">${ic(it.icon)}<span>${it.label}</span></button>`;
  const half = Math.floor(items.length / 2);
  nav.innerHTML = `<i class="ind" aria-hidden="true"></i>${items.slice(0, half).map(btn).join('')}<button class="plus" data-add="0" aria-label="Adaugă mâncare">${ic('plus')}</button>${items.slice(half).map(btn).join('')}`;
  document.body.append(nav);
  const ind = nav.querySelector<HTMLElement>('.ind'), plus = nav.querySelector<HTMLElement>('.plus');
  const tab = (key: string) => nav.querySelector<HTMLElement>(`[data-k="${key}"]`);
  let open = '';

  const place = () => {
    const b = tab(open);
    if (!ind || !b) return;
    ind.style.width = `${b.offsetWidth}px`;
    ind.style.transform = `translateX(${b.offsetLeft}px)`;
    ind.style.opacity = '1';
  };
  addEventListener('resize', place);

  return {
    set(key: string) {
      const chosen = open && open !== key && !still() ? tab(key) : null;
      open = key;
      for (const it of items) {
        const b = tab(it.key), on = it.key === key;
        b?.classList.toggle('on', on);
        if (on) b?.setAttribute('aria-current', 'page'); else b?.removeAttribute('aria-current');
      }
      nav.classList.add('ready');
      place();
      // the icon of the tab just chosen makes its own move, once
      nav.querySelector('.go')?.classList.remove('go');
      chosen?.classList.add('go');
    },
    hide() { nav.classList.remove('ready'); },
    /** A nod from the place where something was just saved. */
    nod(key: string) {
      const el = key === 'add' ? plus : tab(key);
      if (!el || still()) return;
      el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
    },
    /** The slot the + adds to. */
    addTo(i: number) { if (plus) plus.dataset['add'] = String(i); },
  };
}
