import bcrypt from 'bcrypt';

const ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;
export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

let decoy: Promise<string> | undefined;
/** Spends the same time as a real check, so response times do not reveal which emails have an account. */
export const burnPasswordCheck = async (password: string) => {
  decoy ??= hashPassword('decoy-password');
  await verifyPassword(password, await decoy);
};
