import * as vscode from "vscode";
import { UserVisibleError } from "../shared/errors";
import { isRecord } from "../shared/records";

export const NATIVE_EXTENSION_ID = "TypeScriptTeam.native-preview";

export interface NativePreviewExtensionAPI {
  readonly onLanguageServerInitialized: vscode.Event<void>;
  initializeAPIConnection(): Promise<string>;
}

/**
 * Adapt the legacy export and the per-server SDK to the same connection API.
 */
export function adaptNativePreviewAPI(value: unknown): NativePreviewExtensionAPI | undefined {
  if (!isRecord(value) || typeof value.onLanguageServerInitialized !== "function") {
    return undefined;
  }
  const onInitialized = value.onLanguageServerInitialized as vscode.Event<unknown>;
  const legacyInitialize = typeof value.initializeAPIConnection === "function"
    ? (value.initializeAPIConnection as () => Promise<string>).bind(value)
    : undefined;
  let initialize = legacyInitialize;

  return {
    onLanguageServerInitialized(listener, thisArgs, disposables) {
      return onInitialized.call(value, (sdk) => {
        initialize = isRecord(sdk) && typeof sdk.initializeAPIConnection === "function"
          ? (sdk.initializeAPIConnection as () => Promise<string>).bind(sdk)
          : legacyInitialize;
        listener.call(thisArgs);
      }, undefined, disposables);
    },
    async initializeAPIConnection() {
      if (initialize === undefined) {
        throw new UserVisibleError("The TypeScript 7 server did not provide a connection API. Use TypeScript 7 extension version 1.0.2 or 1.0.1.");
      }
      return initialize();
    },
  };
}

/**
 * Activate the native extension and check for its server lifecycle event.
 */
export async function activateNativeExtension(): Promise<NativePreviewExtensionAPI> {
  const extension = vscode.extensions.getExtension<unknown>(NATIVE_EXTENSION_ID);
  if (extension === undefined) {
    throw new UserVisibleError("Install TypeScriptTeam.native-preview 1.0.2 or 1.0.1 to use Full Type Viewer.");
  }
  const exported = await extension.activate();
  const api = adaptNativePreviewAPI(exported);
  if (api === undefined) {
    throw new UserVisibleError("The installed TypeScript 7 extension does not expose the expected API. Use version 1.0.2 or 1.0.1.");
  }
  return api;
}
