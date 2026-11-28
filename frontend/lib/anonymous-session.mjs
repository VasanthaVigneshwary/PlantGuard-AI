export const ANONYMOUS_USER_STORAGE_KEY = "plant-guard-anonymous-user-v1";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getAnonymousUserId(storage, cryptoProvider) {
  try {
    storage = storage ?? globalThis.localStorage;
    cryptoProvider = cryptoProvider ?? globalThis.crypto;
    if (!storage || !cryptoProvider) return null;
    const existing = storage.getItem(ANONYMOUS_USER_STORAGE_KEY);
    if (existing && UUID_V4.test(existing)) return existing.toLowerCase();
    let generated;
    if (typeof cryptoProvider.randomUUID === "function") {
      generated = cryptoProvider.randomUUID();
    } else if (typeof cryptoProvider.getRandomValues === "function") {
      const bytes = cryptoProvider.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      generated = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    } else {
      return null;
    }
    if (!UUID_V4.test(generated)) return null;
    storage.setItem(ANONYMOUS_USER_STORAGE_KEY, generated.toLowerCase());
    return generated.toLowerCase();
  } catch {
    return null;
  }
}
