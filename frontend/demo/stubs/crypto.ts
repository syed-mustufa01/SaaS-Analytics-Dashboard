/* The demo keeps everything in this page and protects nothing, so a readable stand-in is enough. The API uses SHA-256 and bcrypt. */
export const randomToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const hashToken = (token: string) => `demo:${token}`;
export const hashPassword = async (password: string) => `demo:${password}`;
export const verifyPassword = async (password: string, hash: string) => hash === `demo:${password}`;
export const burnPasswordCheck = async () => {};
export const signAccessToken = (userId: string, sessionId: string) => `${userId}.${sessionId}`;
export const verifyAccessToken = (token: string) => {
  const [userId, sessionId] = token.split('.');
  return userId && sessionId ? { userId, sessionId } : null;
};
