// The family dog's name: Нора remembers it at the family photo, the player types it in.
// Kept in the save ("world" section) and used later (the doghouse, the bowl, the end of part 1).

/** Longest name she can write (it has to fit in bubbles and on the plate of the doghouse). */
export const DOG_NAME_MAX = 12;

/** Letters (any alphabet), digits, a space, a hyphen and an apostrophe. Everything else is dropped as typed. */
const ALLOWED = /[^\p{L}\p{N} '’-]/gu;

/** What is kept while typing: no odd characters, no double spaces, no leading space, at most DOG_NAME_MAX. */
export function typingDogName(raw: string): string {
  return raw.replace(ALLOWED, '').replace(/\s+/g, ' ').replace(/^ /, '').slice(0, DOG_NAME_MAX);
}

/** The final name: trimmed, the first letter capital. Undefined if nothing is left. */
export function cleanDogName(raw: string | undefined | null): string | undefined {
  const s = typingDogName(raw ?? '').trim().replace(/^[-'’ ]+|[-'’ ]+$/g, '');
  if (!s) return undefined;
  return s[0].toLocaleUpperCase('ru') + s.slice(1);
}

/** Puts the name into a line: "{name}" marks the spots. */
export function withDogName(line: string, name: string): string {
  return line.split('{name}').join(name);
}
