import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export const hashPassword = (plain: string): Promise<string> => {
    return bcrypt.hash(plain, SALT_ROUNDS);
};

export const comparePassword = (plain: string, hashed: string): Promise<boolean> => {
    return bcrypt.compare(plain, hashed);
};
