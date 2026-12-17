/**
 * Santa's two recordings.
 *
 * Browsers refuse sound until the visitor clicks, taps or presses a key, and phones also refuse a sound that a
 * timer starts later on. So the sound system is switched on inside that first click, and everything after it plays
 * exactly on time.
 */
const CLIPS = {
  /** A far-off "ho ho ho", just before Santa appears. */
  coming: { file: "ho-ho-ho.mp3", volume: 0.62 },
  /** "Ho ho ho, merry Christmas!" as he flies up close. */
  here: { file: "voicebosch-ho-ho-ho-merry-christmas-santa-claus-181123.mp3", volume: 1.3 },
};
type Clip = keyof typeof CLIPS;

/** Tells the music to play more quietly for this many seconds. */
export const QUIET_PLEASE = "xmas-quiet-please";

const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;

export class SantaSound {
  /** Called whenever sound becomes allowed. */
  onAllowed: () => void = () => undefined;
  private context: AudioContext | null = null;
  private files = new Map<Clip, Promise<ArrayBuffer>>();
  private clips = new Map<Clip, AudioBuffer>();
  private playing = new Set<AudioBufferSourceNode>();

  constructor() {
    GESTURES.forEach((name) => window.addEventListener(name, this.switchOn));
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  get isAllowed() {
    return this.context?.state === "running";
  }

  /** Fetches the recordings early, so the first laugh isn't late. */
  download() {
    for (const clip of Object.keys(CLIPS) as Clip[]) {
      if (this.files.has(clip)) continue;
      const file = fetch(`${import.meta.env.BASE_URL}music/${CLIPS[clip].file}`).then((response) => {
        if (!response.ok) throw new Error(`Santa's ${clip} sound: ${response.status}`);
        return response.arrayBuffer();
      });
      file.catch(() => this.files.delete(clip)); // try again next time
      this.files.set(clip, file);
    }
  }

  /** Resolves once both recordings can be played without a delay. */
  async prepare() {
    const { context } = this;
    if (!context) return;
    this.download();
    await Promise.all(
      [...this.files].map(async ([clip, file]) => {
        if (!this.clips.has(clip)) this.clips.set(clip, await context.decodeAudioData((await file).slice(0)));
      })
    );
  }

  private switchOn = () => {
    if (this.isAllowed) return;
    this.context ??= new AudioContext();
    this.context.resume().then(
      () => this.isAllowed && this.onAllowed(),
      () => undefined
    );
  };

  // The flight stops while the visitor is in another tab, so the voice waits with it
  private onVisibility = () => {
    if (document.hidden) this.context?.suspend().catch(() => undefined);
    else this.context?.resume().catch(() => undefined);
  };

  /** `side` is where it comes from: -1 left to 1 right. Returns the length in seconds. */
  play(clip: Clip, side = 0) {
    const { context } = this;
    const buffer = this.clips.get(clip);
    if (!context || !buffer) return 0;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const volume = context.createGain();
    volume.gain.value = CLIPS[clip].volume;
    const pan = context.createStereoPanner();
    pan.pan.value = side * 0.6;
    source.connect(volume).connect(pan).connect(context.destination);
    source.onended = () => this.playing.delete(source);
    this.playing.add(source);
    source.start();
    window.dispatchEvent(new CustomEvent(QUIET_PLEASE, { detail: buffer.duration }));
    return buffer.duration;
  }

  dispose() {
    GESTURES.forEach((name) => window.removeEventListener(name, this.switchOn));
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.playing.forEach((source) => source.stop());
    this.context?.close().catch(() => undefined);
    this.context = null;
  }
}
