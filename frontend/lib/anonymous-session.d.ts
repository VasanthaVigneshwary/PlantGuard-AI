export const ANONYMOUS_USER_STORAGE_KEY: string;
export function getAnonymousUserId(
  storage?: Pick<Storage, "getItem" | "setItem">,
  cryptoProvider?: Pick<Crypto, "randomUUID" | "getRandomValues">,
): string | null;
