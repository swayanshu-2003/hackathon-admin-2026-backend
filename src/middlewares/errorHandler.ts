import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { AppError } from '@/utils/AppError';
import { env } from '@/config/env';

export const errorHandler = (
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
): void => {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            status: 'error',
            message: err.message,
        });
        return;
    }

    console.error('[Error]', err);

    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        status: 'error',
        message: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
        ...(env.NODE_ENV !== 'production' && { stack: err.stack }),
    });
};
