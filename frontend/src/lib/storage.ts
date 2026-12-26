/** Small choices this browser remembers. Never used for business or personal data. */
export const readStored = (key: string) => {
  try {
    return localStorage.getItem(`tessaly:${key}`);
  } catch {
    return null;
  }
};
export const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(`tessaly:${key}`, value);
  } catch {
    // Storage can be full or blocked. The choice then lasts until the page closes.
  }
};
