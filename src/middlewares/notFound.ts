import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';

export const notFound = (_req: Request, res: Response, _next: NextFunction): void => {
    res.status(StatusCodes.NOT_FOUND).json({
        status: 'error',
        message: `Route ${_req.originalUrl} not found`,
    });
};
