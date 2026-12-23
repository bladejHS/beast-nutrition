/* The body as one thin line, from the front, the side and the back: the pose of a progress photo, and the map of the
   injection sites. `extra` is drawn on top, in the same 40 × 62 frame. */

export type Pose = 'front' | 'side' | 'back';

export function outline(k: Pose, extra = ''): string {
  const front = '<path pathLength="1" d="M17.8 12.8v2.4C16 16.8 12.6 17 10.8 18.4 9.2 19.8 8.9 23 8.6 25.5L7.2 36c-.1 1.6 1.7 1.9 2.1.4L12.3 25c.6 3 1.1 5 1 7-.3 2.5-1.3 4.5-1.3 7.5l1.4 19.5c0 1.2 3 1.2 3.2 0L20 41.5 23.4 59c.2 1.2 3.2 1.2 3.2 0L28 39.5c0-3-1-5-1.3-7.5-.1-2 .4-4 1-7l3 11.4c.4 1.5 2.2 1.2 2.1-.4l-1.4-10.5c-.3-2.5-.6-5.7-2.2-7.1-1.8-1.4-5.2-1.6-7-3.2v-2.4"/>';
  const body = k === 'side'
    ? '<path pathLength="1" d="M18.3 12.9c-.2 2.1-2.2 3.5-3 6.1-1 3-.4 6 .4 9 .2 3-1.2 5.5-1 9L17 59c0 1.2 6 1.2 6 0l-1.6-11 2.2-11c.4-3.5-.4-6 0-9 1-3.4 1.4-7 0-10-.8-1.6-1.8-2.9-1.8-5.1"/><path pathLength="1" d="M19.4 20.5c-1 4-.6 7.5.2 10l1.4 7"/>'
    : `${front}${k === 'back' ? '<path pathLength="1" d="M20 19v14M15.6 20.8c.8 2.2 1.7 3.2 2.7 3.5M24.4 20.8c-.8 2.2-1.7 3.2-2.7 3.5"/>' : '<path pathLength="1" d="M14.8 19.4c1.7.8 3.2.9 4.2.4M25.2 19.4c-1.7.8-3.2.9-4.2.4"/>'}`;
  return `<svg viewBox="0 0 40 62" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><ellipse pathLength="1" cx="20" cy="7.5" rx="4.2" ry="5"/>${body}${extra}</svg>`;
}
