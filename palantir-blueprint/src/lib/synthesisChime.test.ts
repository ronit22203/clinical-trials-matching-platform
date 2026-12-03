import { afterEach, describe, expect, it } from "vitest";
import { playSynthesisChime, primeSynthesisChime } from "./synthesisChime";

class FakeAudioContext {
  static created: FakeAudioContext[] = [];
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {};
  tones: { frequency: { value: number } }[] = [];

  constructor() {
    FakeAudioContext.created.push(this);
  }

  resume() {
    this.state = "running";
    return Promise.resolve();
  }

  createOscillator() {
    const tone = { frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
    this.tones.push(tone);
    return tone;
  }

  createGain() {
    return {
      gain: {
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
      connect() {},
    };
  }
}

describe("synthesis chime", () => {
  afterEach(() => {
    FakeAudioContext.created = [];
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      writable: true,
      value: undefined,
    });
  });

  function install() {
    class FreshContext extends FakeAudioContext {}
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: globalThis,
    });
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      writable: true,
      value: FreshContext,
    });
  }

  it("resumes audio when a search starts", async () => {
    install();
    primeSynthesisChime();
    await Promise.resolve();
    expect(FakeAudioContext.created[0]?.state).toBe("running");
  });

  it("plays two quiet notes when synthesis finishes", () => {
    install();
    primeSynthesisChime();
    playSynthesisChime();
    const created = FakeAudioContext.created;
    const tones = created[created.length - 1]?.tones ?? [];
    expect(tones.map((tone) => tone.frequency.value)).toEqual([523.25, 659.25]);
  });
});
