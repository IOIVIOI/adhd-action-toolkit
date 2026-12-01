const prefix =
  import.meta.env.VITE_STORAGE_PREFIX?.trim() || "adhd_action_toolkit";

export const STORAGE_PREFIX = prefix;

export function storageKey(suffix: string) {
  return `${STORAGE_PREFIX}_${suffix}`;
}
