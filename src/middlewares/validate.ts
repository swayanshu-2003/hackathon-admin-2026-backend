import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { StatusCodes } from 'http-status-codes';

export const validate =
    (schema: ZodSchema) =>
        (req: Request, res: Response, next: NextFunction): void => {
            const result = schema.safeParse({
                body: req.body,
                query: req.query,
                params: req.params,
            });

            if (!result.success) {
                res.status(StatusCodes.UNPROCESSABLE_ENTITY).json({
                    status: 'error',
                    message: 'Validation failed',
                    errors: result.error.flatten().fieldErrors,
                });
                return;
            }

            req.body = result.data.body;
            req.query = result.data.query;
            req.params = result.data.params;
            next();
        };
