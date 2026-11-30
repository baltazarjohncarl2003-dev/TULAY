/** One-time message shown after a server redirect (read and cleared by components/flash-toast). */
export const FLASH_COOKIE = "tulay_flash";

export const FLASH_MESSAGES = {
  confirmed: "Email confirmed. Welcome to BUYSON!",
  signed_in: "Signed in. Welcome back!",
  password_updated: "Password updated. You're signed in.",
} as const;

export const FLASH_ERRORS = {} as const;

export type FlashKey = keyof typeof FLASH_MESSAGES | keyof typeof FLASH_ERRORS;

// Not httpOnly: the browser reads and deletes it. It holds only a key, never user data.
export const FLASH_OPTIONS = { path: "/", maxAge: 60, sameSite: "lax" as const };
