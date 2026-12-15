export type SpeechState = "loading" | "ready" | "playing" | "blocked" | "unavailable";
type AudioClip = Pick<HTMLAudioElement, "play" | "pause" | "src" | "onended" | "onerror">;

// Own a single step's audio, including autoplay restrictions and late responses.
export function createTourSpeech(options: {
  load: (signal: AbortSignal) => Promise<Blob>;
  onState: (state: SpeechState) => void;
  onEnded: () => void;
  createAudio?: () => AudioClip;
  createUrl?: (blob: Blob) => string;
  revokeUrl?: (url: string) => void;
}) {
  const controller = new AbortController();
  let audio: AudioClip | null = null, url: string | null = null;
  let stopped = false, paused = false, completed = false;
  let attempt = 0;
  const state = (value: SpeechState) => { if (!stopped) options.onState(value); };
  const play = async () => {
    if (!audio || stopped || paused || completed) return;
    const id = ++attempt;
    try { await audio.play(); if (!stopped && !paused && id === attempt) state("playing"); }
    catch (error) { if (!stopped && !paused && id === attempt) state(error instanceof Error && error.name === "NotAllowedError" ? "blocked" : "unavailable"); }
  };
  return {
    async start() {
      state("loading");
      try {
        const blob = await options.load(controller.signal);
        if (stopped) return;
        url = (options.createUrl ?? URL.createObjectURL)(blob);
        audio = (options.createAudio ?? (() => new Audio()))();
        audio.src = url;
        audio.onended = () => { if (!stopped && !paused && !completed) { completed = true; options.onEnded(); } };
        audio.onerror = () => state("unavailable");
        state("ready");
        await play();
      } catch { if (!stopped) state("unavailable"); }
    },
    pause() { paused = true; attempt++; audio?.pause(); },
    resume() { paused = false; void play(); },
    stop() {
      stopped = true; attempt++; controller.abort();
      if (audio) { audio.pause(); audio.onended = null; audio.onerror = null; audio.src = ""; }
      if (url) (options.revokeUrl ?? URL.revokeObjectURL)(url);
      audio = null; url = null;
    },
  };
}
