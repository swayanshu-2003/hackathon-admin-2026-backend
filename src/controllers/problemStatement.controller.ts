import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db } from '@/config/database';
import { generateProblemStatementId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess, sendCreated } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const createProblemStatementSchema = z.object({
    body: z.object({
        psId: z.string().min(1, 'PS ID is required'),
        title: z.string().min(1, 'Title is required'),
        description: z.string().min(1, 'Description is required'),
        document: z.string().url('Document must be a valid URL').optional(),
        relatedOrganization: z.array(z.string()).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const updateProblemStatementSchema = z.object({
    body: z.object({
        psId: z.string().min(1).optional(),
        title: z.string().min(1).optional(),
        description: z.string().min(1).optional(),
        document: z.string().url().nullable().optional(),
        relatedOrganization: z.array(z.string()).nullable().optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const problemStatementIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const assignJudgeSchema = z.object({
    body: z.object({
        judgeId: z.string().min(1, 'Judge ID is required'),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const unassignJudgeParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string(), judgeId: z.string() }),
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * GET /api/problem-statements/all
 */
export const listProblemStatements = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const problemStatements = await db.problemStatement.findMany({
            orderBy: { createdAt: 'desc' },
            include: { judges: { select: { id: true, name: true, email: true } } },
        });
        sendSuccess(res, problemStatements, 'Problem statements retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/problem-statements/create
 */
export const createProblemStatement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { psId, title, description, document, relatedOrganization } =
            req.body as z.infer<typeof createProblemStatementSchema>['body'];

        const psIdExists = await db.problemStatement.findUnique({ where: { psId } });
        if (psIdExists) return next(AppError.conflict('A problem statement with this PS ID already exists'));

        const problemStatement = await db.problemStatement.create({
            data: {
                id: generateProblemStatementId(),
                psId,
                title,
                description,
                document: document ?? null,
                relatedOrganization: relatedOrganization ?? Prisma.JsonNull,
            },
            include: { judges: { select: { id: true, name: true, email: true } } },
        });

        sendCreated(res, problemStatement, 'Problem statement created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/problem-statements/edit/:id
 */
export const updateProblemStatement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const body = req.body as z.infer<typeof updateProblemStatementSchema>['body'];

        const existing = await db.problemStatement.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Problem statement not found'));
        }

        const data: Record<string, unknown> = {};
        if (body.psId !== undefined) data.psId = body.psId;
        if (body.title !== undefined) data.title = body.title;
        if (body.description !== undefined) data.description = body.description;
        if ('document' in body) data.document = body.document ?? null;
        if ('relatedOrganization' in body) data.relatedOrganization = body.relatedOrganization ?? null;

        const updated = await db.problemStatement.update({
            where: { id },
            data,
            include: { judges: { select: { id: true, name: true, email: true } } },
        });

        sendSuccess(res, updated, 'Problem statement updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/problem-statements/delete/:id
 */
export const deleteProblemStatement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const existing = await db.problemStatement.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Problem statement not found'));
        }
        await db.problemStatement.delete({ where: { id } });
        sendSuccess(res, null, 'Problem statement deleted successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/problem-statements/:id/judges
 * Assign a judge to a problem statement.
 */
export const assignJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const { judgeId } = req.body as z.infer<typeof assignJudgeSchema>['body'];

        const ps = await db.problemStatement.findUnique({ where: { id } });
        if (!ps) return next(AppError.notFound('Problem statement not found'));

        const judge = await db.judge.findUnique({ where: { id: judgeId } });
        if (!judge) return next(AppError.notFound('Judge not found'));

        const updated = await db.problemStatement.update({
            where: { id },
            data: { judges: { connect: { id: judgeId } } },
            include: { judges: { select: { id: true, name: true, email: true } } },
        });

        sendSuccess(res, updated, 'Judge assigned to problem statement successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/problem-statements/:id/judges/:judgeId
 * Unassign a judge from a problem statement.
 */
export const unassignJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id, judgeId } = req.params;

        const ps = await db.problemStatement.findUnique({ where: { id }, include: { judges: true } });
        if (!ps) return next(AppError.notFound('Problem statement not found'));

        const isAssigned = ps.judges.some((j) => j.id === judgeId);
        if (!isAssigned) return next(AppError.notFound('Judge is not assigned to this problem statement'));

        const updated = await db.problemStatement.update({
            where: { id },
            data: { judges: { disconnect: { id: judgeId } } },
            include: { judges: { select: { id: true, name: true, email: true } } },
        });

        sendSuccess(res, updated, 'Judge unassigned from problem statement successfully');
    } catch (err) {
        next(err);
    }
};
