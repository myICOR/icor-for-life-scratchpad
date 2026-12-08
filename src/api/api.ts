/* ICOR Scratchpad's API for the other ICOR for Life plugins (suite
 * contract, 2 Dec 2026: Scratchpad owns quick capture). Reached as
 * app.plugins.plugins["icor-for-life-scratchpad"].api; callers feature-
 * detect every method and fall back to Obsidian's own commands without it.
 *
 *   api.version                  this plugin's version, a string
 *   api.capture({ text, quiet }) adds the text as a new line at the end of
 *                                today's daily note, the same as Quick
 *                                capture (with the time when the member
 *                                turned that on). Resolves with the note's
 *                                path, or null when the text was empty.
 *                                Shows the same notice unless quiet is
 *                                true. Rejects with a plain-words Error
 *                                when the note cannot be written.
 *   api.open()                   brings the floating window forward the
 *                                way the shortcut does (on the note the
 *                                member chose, ready to type); where the
 *                                window is off or on the phone, opens the
 *                                quick capture box instead.
 *
 * Pure: the plugin hands its own functions in, so the test pins the shape
 * other plugins see. */

export interface CaptureRequest {
  readonly text: string;
  /* No notice: the caller says it in its own words. */
  readonly quiet?: boolean;
}

export interface ScratchpadApi {
  readonly version: string;
  capture(request: CaptureRequest): Promise<string | null>;
  open(): Promise<void>;
}

export interface ApiHost {
  version: string;
  capture(text: string, quiet: boolean): Promise<string | null>;
  open(): Promise<void>;
}

export function makeApi(host: ApiHost): ScratchpadApi {
  return Object.freeze({
    version: host.version,
    capture: async (request: CaptureRequest): Promise<string | null> => {
      const text = request && typeof request.text === 'string' ? request.text : '';
      if (text.trim() === '') return null;
      return host.capture(text, request.quiet === true);
    },
    open: (): Promise<void> => host.open(),
  });
}
