import jwt from 'jsonwebtoken';
import { env } from '@/config/env';

export type JwtRole = 'admin' | 'judge';

export interface JwtPayload {
    id: string;
    role: JwtRole;
}

export const signToken = (payload: JwtPayload): string => {
    return jwt.sign(payload, env.JWT_SECRET);
};

export const verifyToken = (token: string): JwtPayload => {
    return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
};
