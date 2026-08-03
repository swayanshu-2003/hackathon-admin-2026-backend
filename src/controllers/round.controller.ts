import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db } from '@/config/database';
import { generateRoundId, generateSubRoundId, generateCriteriaId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess, sendCreated } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const createRoundSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Round name is required'),
        description: z.string().optional(),
        order: z.number().int().min(1).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const updateRoundSchema = z.object({
    body: z.object({
        name: z.string().min(1).optional(),
        description: z.string().nullable().optional(),
        order: z.number().int().min(1).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const roundIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const createSubRoundSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Sub-round name is required'),
        description: z.string().optional(),
        order: z.number().int().min(1).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ roundId: z.string() }),
});

export const updateSubRoundSchema = z.object({
    body: z.object({
        name: z.string().min(1).optional(),
        description: z.string().nullable().optional(),
        order: z.number().int().min(1).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ roundId: z.string(), subRoundId: z.string() }),
});

export const subRoundParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ roundId: z.string(), subRoundId: z.string() }),
});

export const createCriteriaSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Criteria name is required'),
        description: z.string().optional(),
        maxMarks: z.number().positive('Max marks must be a positive number'),
    }),
    query: z.object({}).optional(),
    params: z.object({ roundId: z.string(), subRoundId: z.string() }),
});

export const updateCriteriaSchema = z.object({
    body: z.object({
        name: z.string().min(1).optional(),
        description: z.string().nullable().optional(),
        maxMarks: z.number().positive().optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const criteriaIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

// ─── Round Controllers ────────────────────────────────────────────────────────

/**
 * POST /api/rounds/create
 * Creates a round and automatically creates a default sub-round inside a transaction.
 */
export const createRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { name, description, order } = req.body as z.infer<typeof createRoundSchema>['body'];
        const roundOrder = order ?? (await db.evaluationRound.count()) + 1;

        const round = await db.$transaction(async (tx) => {
            const created = await tx.evaluationRound.create({
                data: {
                    id: generateRoundId(),
                    name,
                    description: description ?? null,
                    order: roundOrder,
                },
            });

            await tx.subRound.create({
                data: {
                    id: generateSubRoundId(),
                    roundId: created.id,
                    name: 'Default',
                    description: 'Default sub-round',
                    order: 1,
                    isDefault: true,
                },
            });

            return tx.evaluationRound.findUnique({
                where: { id: created.id },
                include: {
                    subRounds: { orderBy: { order: 'asc' }, include: { criteria: true } },
                },
            });
        });

        sendCreated(res, round, 'Evaluation round created with default sub-round');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/rounds/all
 */
export const listRounds = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const rounds = await db.evaluationRound.findMany({
            orderBy: { order: 'asc' },
            include: {
                subRounds: {
                    orderBy: { order: 'asc' },
                    include: { _count: { select: { criteria: true } } },
                },
            },
        });
        sendSuccess(res, rounds, 'Evaluation rounds retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/rounds/:id
 */
export const getRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const round = await db.evaluationRound.findUnique({
            where: { id: req.params.id },
            include: {
                subRounds: {
                    orderBy: { order: 'asc' },
                    include: { criteria: { orderBy: { createdAt: 'asc' } } },
                },
            },
        });
        if (!round) return next(AppError.notFound('Evaluation round not found'));
        sendSuccess(res, round, 'Evaluation round retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/rounds/edit/:id
 */
export const updateRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const body = req.body as z.infer<typeof updateRoundSchema>['body'];

        const existing = await db.evaluationRound.findUnique({ where: { id } });
        if (!existing) return next(AppError.notFound('Evaluation round not found'));

        const data: Record<string, unknown> = {};
        if (body.name !== undefined) data.name = body.name;
        if ('description' in body) data.description = body.description ?? null;
        if (body.order !== undefined) data.order = body.order;

        const updated = await db.evaluationRound.update({
            where: { id },
            data,
            include: {
                subRounds: { orderBy: { order: 'asc' }, include: { criteria: true } },
            },
        });

        sendSuccess(res, updated, 'Evaluation round updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/rounds/:id/activate
 * Sets one round as active and deactivates all others atomically.
 */
export const activateRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const existing = await db.evaluationRound.findUnique({ where: { id } });
        if (!existing) return next(AppError.notFound('Evaluation round not found'));

        await db.$transaction([
            db.evaluationRound.updateMany({ data: { isActive: false } }),
            db.evaluationRound.update({ where: { id }, data: { isActive: true } }),
        ]);

        sendSuccess(res, null, `Round "${existing.name}" is now the active round`);
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/rounds/delete/:id
 * Cascade deletes all sub-rounds, criteria, and scores via DB cascade.
 */
export const deleteRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const existing = await db.evaluationRound.findUnique({ where: { id } });
        if (!existing) return next(AppError.notFound('Evaluation round not found'));
        await db.evaluationRound.delete({ where: { id } });
        sendSuccess(res, null, 'Evaluation round deleted successfully');
    } catch (err) {
        next(err);
    }
};

// ─── Sub-round Controllers ────────────────────────────────────────────────────

/**
 * POST /api/rounds/:roundId/sub-rounds/create
 */
export const createSubRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { roundId } = req.params;
        const { name, description, order } = req.body as z.infer<typeof createSubRoundSchema>['body'];

        const round = await db.evaluationRound.findUnique({ where: { id: roundId } });
        if (!round) return next(AppError.notFound('Evaluation round not found'));

        const count = await db.subRound.count({ where: { roundId } });
        const subRoundOrder = order ?? count + 1;

        const subRound = await db.subRound.create({
            data: {
                id: generateSubRoundId(),
                roundId,
                name,
                description: description ?? null,
                order: subRoundOrder,
                isDefault: false,
            },
            include: { criteria: true },
        });

        sendCreated(res, subRound, 'Sub-round created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/rounds/:roundId/sub-rounds/edit/:subRoundId
 */
export const updateSubRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { subRoundId } = req.params;
        const body = req.body as z.infer<typeof updateSubRoundSchema>['body'];

        const existing = await db.subRound.findUnique({ where: { id: subRoundId } });
        if (!existing) return next(AppError.notFound('Sub-round not found'));

        const data: Record<string, unknown> = {};
        if (body.name !== undefined) data.name = body.name;
        if ('description' in body) data.description = body.description ?? null;
        if (body.order !== undefined) data.order = body.order;

        const updated = await db.subRound.update({
            where: { id: subRoundId },
            data,
            include: { criteria: true },
        });

        sendSuccess(res, updated, 'Sub-round updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/rounds/:roundId/sub-rounds/delete/:subRoundId
 * Enforces: a round must always have at least one sub-round.
 */
export const deleteSubRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { roundId, subRoundId } = req.params;

        const existing = await db.subRound.findUnique({ where: { id: subRoundId } });
        if (!existing) return next(AppError.notFound('Sub-round not found'));
        if (existing.roundId !== roundId) return next(AppError.badRequest('Sub-round does not belong to this round'));

        const count = await db.subRound.count({ where: { roundId } });
        if (count <= 1) {
            return next(AppError.badRequest('Cannot delete the only sub-round. A round must always have at least one sub-round.'));
        }

        await db.subRound.delete({ where: { id: subRoundId } });
        sendSuccess(res, null, 'Sub-round deleted successfully');
    } catch (err) {
        next(err);
    }
};

// ─── Criteria Controllers ─────────────────────────────────────────────────────

/**
 * POST /api/rounds/:roundId/sub-rounds/:subRoundId/criteria/create
 */
export const createCriteria = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { subRoundId } = req.params;
        const { name, description, maxMarks } = req.body as z.infer<typeof createCriteriaSchema>['body'];

        const subRound = await db.subRound.findUnique({ where: { id: subRoundId } });
        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        const criteria = await db.criteria.create({
            data: {
                id: generateCriteriaId(),
                subRoundId,
                name,
                description: description ?? null,
                maxMarks,
            },
        });

        sendCreated(res, criteria, 'Criteria created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/rounds/criteria/edit/:id
 */
export const updateCriteria = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const body = req.body as z.infer<typeof updateCriteriaSchema>['body'];

        const existing = await db.criteria.findUnique({ where: { id } });
        if (!existing) return next(AppError.notFound('Criteria not found'));

        const data: Record<string, unknown> = {};
        if (body.name !== undefined) data.name = body.name;
        if ('description' in body) data.description = body.description ?? null;
        if (body.maxMarks !== undefined) data.maxMarks = body.maxMarks;

        const updated = await db.criteria.update({ where: { id }, data });
        sendSuccess(res, updated, 'Criteria updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/rounds/criteria/delete/:id
 */
export const deleteCriteria = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const existing = await db.criteria.findUnique({ where: { id } });
        if (!existing) return next(AppError.notFound('Criteria not found'));
        await db.criteria.delete({ where: { id } });
        sendSuccess(res, null, 'Criteria deleted successfully');
    } catch (err) {
        next(err);
    }
};
