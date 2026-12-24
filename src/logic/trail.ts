/* The way in, step by step: where each screen stood and what was tapped on it, so that the way back leads to the same
   place and a photo returns into the picture it came from. */
export interface Step {
  /** The screen that was left. */
  place: string;
  /** How far down it was. */
  y: number;
  /** The selector of the picture that was tapped; empty when it had none. */
  tile: string;
}

export function makeTrail() {
  let steps: Step[] = [];
  return {
    push(step: Step) { steps.push(step); },
    /** The last step that led away from `place`; it leaves the trail with all that came after it. Null when the way back
     *  leads to a screen that was never left. */
    back(place: string): Step | null {
      const at = steps.map((x) => x.place).lastIndexOf(place), step = steps[at] ?? null;
      steps = steps.slice(0, Math.max(0, at));
      return step;
    },
    clear() { steps = []; },
  };
}
