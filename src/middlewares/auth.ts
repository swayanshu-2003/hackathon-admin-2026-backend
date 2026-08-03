import { Request, Response, NextFunction } from 'express';
import { verifyToken, JwtPayload, JwtRole } from '@/utils/jwt';
import { AppError } from '@/utils/AppError';

// Augment Express Request to carry the authenticated user payload
declare global {
    namespace Express {
        interface Request {
            user?: JwtPayload;
        }
    }
}

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next(AppError.unauthorized('Missing or invalid authorization header'));
    }

    const token = authHeader.slice(7);
    try {
        req.user = verifyToken(token);
        next();
    } catch {
        next(AppError.unauthorized('Invalid or expired token'));
    }
};

export const requireRole = (...roles: JwtRole[]) =>
    (req: Request, _res: Response, next: NextFunction): void => {
        if (!req.user || !roles.includes(req.user.role)) {
            return next(AppError.forbidden('Insufficient permissions'));
        }
        next();
    };
