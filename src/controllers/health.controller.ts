import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import prisma from '@/config/database';

export class HealthController {
    async check(_req: Request, res: Response): Promise<void> {
        try {
            await prisma.$queryRaw`SELECT 1`;
            res.status(StatusCodes.OK).json({
                status: 'ok',
                timestamp: new Date().toISOString(),
                database: 'connected',
            });
        } catch {
            res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
                status: 'error',
                timestamp: new Date().toISOString(),
                database: 'disconnected',
            });
        }
    }
}

