/** camelCase ASCII key from a display name, or '' when nothing usable is left. */
export function camelKey(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'\u2018\u2019]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const key = words
    .map((w, i) => {
      const word = /^[A-Z0-9]+$/.test(w) ? w.toLowerCase() : w; // "XP" -> "xp"
      return i === 0 ? word[0].toLowerCase() + word.slice(1) : word[0].toUpperCase() + word.slice(1);
    })
    .join('');
  return /^\d/.test(key) ? `_${key}` : key;
}

/** Hands out unique keys: a repeated key gets `_2`, `_3` and so on, in the order they are asked for. */
export function uniqueKeys(): (wanted: string) => string {
  const taken = new Set<string>();
  return wanted => {
    let key = wanted;
    for (let n = 2; taken.has(key); n++) key = `${wanted}_${n}`;
    taken.add(key);
    return key;
  };
}
