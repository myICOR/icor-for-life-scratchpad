/* What a quick capture writes, as pure text functions, so the test pins the
 * exact bytes that land in today's daily note.
 *
 * A capture is ADDED to the note, never put in place of anything: the text
 * before it is kept byte for byte, and the capture goes on a new line at the
 * end (release qualification I6, 2026-12-02). The floating window follows the
 * same rule for its caret: it opens on a fresh empty line at the end of the
 * note, ready to type. */

/* The time a capture is stamped with when the member turned that on. */
export const CAPTURE_TIME_FORMAT = 'HH:mm';

/* The line a capture adds, or '' when there is nothing to add. Line breaks
   from a share sheet are kept as lines; the time, when there is one, goes
   in front of the first. */
export function captureLine(text: string, time: string | null): string {
  const body = text.replace(/\r\n?/g, '\n').trim();
  if (body === '') return '';
  return time ? `${time} ${body}` : body;
}

/* The note's text with `line` added as a new line at the end. Everything
   already there is kept as it is; only a missing final line break is added
   before the capture, so the capture never joins the last line. */
export function appendLine(content: string, line: string): string {
  if (line === '') return content;
  if (content === '') return `${line}\n`;
  return `${content}${content.endsWith('\n') ? '' : '\n'}${line}\n`;
}

/* Whether the floating window has to start a new line before the caret can
   sit on an empty one at the end. An empty last line is already that line,
   so opening the window twice never adds two. */
export function needsNewLine(lastLine: string): boolean {
  return lastLine.trim() !== '';
}
