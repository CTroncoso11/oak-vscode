/* The browser and Node both have these, and only Node has Buffer. */
const CHUNK = 0x8000;

export const bytesOf = (base64: string): Uint8Array => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

export function base64Of(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let chars = '';
  for (let at = 0; at < bytes.length; at += CHUNK) chars += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
  return btoa(chars);
}
