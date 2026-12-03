// Short two-note chime played when a clinical summary finishes.
// The context is resumed on the search click so the later completion
// is allowed to make sound.

let audio: AudioContext | null = null;

function context(): AudioContext | null {
  const Ctx = window.AudioContext
    ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audio || !(audio instanceof Ctx)) audio = new Ctx();
  return audio;
}

/** Call from the click or keypress that starts a search, before any await. */
export function primeSynthesisChime(): void {
  if (typeof window === "undefined") return;
  const ctx = context();
  if (ctx?.state === "suspended") void ctx.resume();
}

export function playSynthesisChime(): void {
  if (typeof window === "undefined") return;
  const ctx = context();
  if (!ctx) return;

  const ring = () => {
    const now = ctx.currentTime;
    for (const [index, frequency] of [523.25, 659.25].entries()) {
      const tone = ctx.createOscillator();
      const level = ctx.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      const start = now + index * 0.12;
      level.gain.setValueAtTime(0.0001, start);
      level.gain.exponentialRampToValueAtTime(0.04, start + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      tone.connect(level);
      level.connect(ctx.destination);
      tone.start(start);
      tone.stop(start + 0.24);
    }
  };

  if (ctx.state === "suspended") {
    void ctx.resume().then(ring).catch(() => undefined);
    return;
  }
  ring();
}
