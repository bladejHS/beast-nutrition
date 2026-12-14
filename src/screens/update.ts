/** "Actualizează acum" (2026-11-16): drops the installed service worker and the app's caches (not the data: that is in
 *  localStorage and IndexedDB), then loads the app fresh from the network. */

/** bladejhs.github.io hosts every Beast app on one origin, so the service workers and caches of HYBRID and the others
 *  are visible from here (2026-12-14): only NUTRIX's own are touched. */
export const ownWorker = (scope: string, base: string) => scope.startsWith(base);
export const ownCache = (name: string, keep: string[] = []) => name.startsWith('bn-') && !keep.includes(name);

export async function forceUpdate(keep: string[] = []) {
  try {
    const base = new URL('./', location.href).href;
    const regs = await navigator.serviceWorker?.getRegistrations?.() ?? [];
    await Promise.all(regs.filter((r) => ownWorker(r.scope, base)).map((r) => r.unregister()));
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => ownCache(k, keep)).map((k) => caches.delete(k)));
  } catch { /* whatever could be cleared is cleared */ }
  location.reload();
}
