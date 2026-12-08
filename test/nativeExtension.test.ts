import { describe, expect, it, vi } from "vitest";

vi.mock("vscode", () => ({ extensions: { getExtension: vi.fn() } }));

import { adaptNativePreviewAPI } from "../src/native/nativeExtension";

describe("native-preview API adapter", () => {
  it("rejects exports without a server lifecycle event", () => {
    expect(adaptNativePreviewAPI(undefined)).toBeUndefined();
    expect(adaptNativePreviewAPI({ onLanguageServerInitialized: "no" })).toBeUndefined();
  });

  it("opens the legacy pipe from the extension export", async () => {
    const source = eventSource();
    const api = adaptNativePreviewAPI({
      onLanguageServerInitialized: source.event,
      initializeAPIConnection: async () => "/tmp/legacy",
    })!;
    const ready = vi.fn();
    api.onLanguageServerInitialized(ready);
    source.fire();
    expect(ready).toHaveBeenCalledOnce();
    await expect(api.initializeAPIConnection()).resolves.toBe("/tmp/legacy");
  });

  it("uses each new SDK before notifying listeners and clears an obsolete SDK", async () => {
    const source = eventSource();
    const api = adaptNativePreviewAPI({ onLanguageServerInitialized: source.event })!;
    const connections: Promise<string>[] = [];
    api.onLanguageServerInitialized(() => connections.push(api.initializeAPIConnection()));

    for (const pipe of ["/tmp/first", "/tmp/restarted"]) {
      source.fire({
        pipe,
        async initializeAPIConnection(this: { pipe: string }) { return this.pipe; },
      });
      await expect(connections.at(-1)).resolves.toBe(pipe);
    }
    source.fire({});
    await expect(connections.at(-1)).rejects.toThrow("did not provide a connection API");
  });
});

function eventSource() {
  let listener: (sdk: unknown) => void;
  return {
    event(callback: (sdk: unknown) => void) {
      listener = callback;
      return { dispose() {} };
    },
    fire(sdk?: unknown) { listener(sdk); },
  };
}
