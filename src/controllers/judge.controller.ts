import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db } from '@/config/database';
import { hashPassword, comparePassword } from '@/utils/hash';
import { signToken } from '@/utils/jwt';
import { generateJudgeId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess, sendCreated } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const loginJudgeSchema = z.object({
    body: z.object({
        email: z.string().email('Invalid email address'),
        password: z.string().min(1, 'Password is required'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const createJudgeSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Name is required'),
        email: z.string().email('Invalid email address'),
        phoneNo: z.string().min(1, 'Phone number is required'),
        password: z.string().min(6, 'Password must be at least 6 characters'),
        organization: z.string().min(1, 'Organization is required'),
        designation: z.string().min(1, 'Designation is required'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const updateJudgeSchema = z.object({
    body: z.object({
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        phoneNo: z.string().min(1).optional(),
        password: z.string().min(6).optional(),
        organization: z.string().min(1).optional(),
        designation: z.string().min(1).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const judgeIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const safeJudge = (judge: {
    id: string;
    name: string;
    email: string;
    phoneNo: string;
    organization: string;
    designation: string;
    createdAt: Date;
    updatedAt: Date;
    problemStatements?: Array<{ id: string; title: string; description: string; document: string | null; relatedOrganization: unknown; createdAt: Date; updatedAt: Date }>;
}) => ({
    id: judge.id,
    name: judge.name,
    email: judge.email,
    phoneNo: judge.phoneNo,
    organization: judge.organization,
    designation: judge.designation,
    problemStatements: judge.problemStatements ?? [],
    createdAt: judge.createdAt,
    updatedAt: judge.updatedAt,
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * POST /api/judges/login
 */
export const loginJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { email, password } = req.body as z.infer<typeof loginJudgeSchema>['body'];
        const judge = await db.judge.findUnique({ where: { email } });
        if (!judge || !(await comparePassword(password, judge.password))) {
            return next(AppError.unauthorized('Invalid credentials'));
        }
        const token = signToken({ id: judge.id, role: 'judge' });
        sendSuccess(res, { judge: safeJudge(judge), token }, 'Login successful');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/judges
 * List all judges — admin only.
 */
export const listJudges = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judges = await db.judge.findMany({
            orderBy: { createdAt: 'desc' },
            include: { problemStatements: true },
        });
        sendSuccess(res, judges.map(safeJudge), 'Judges retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/judges
 * Create a new judge — admin only.
 */
export const createJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { name, email, phoneNo, password, organization, designation } =
            req.body as z.infer<typeof createJudgeSchema>['body'];

        const exists = await db.judge.findUnique({ where: { email } });
        if (exists) {
            return next(AppError.conflict('Email already in use'));
        }

        const hashed = await hashPassword(password);
        const judge = await db.judge.create({
            data: { id: generateJudgeId(), name, email, phoneNo, password: hashed, organization, designation },
            include: { problemStatements: true },
        });
        sendCreated(res, safeJudge(judge), 'Judge created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/judges/:id
 * Edit a judge — admin only.
 */
export const updateJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const body = req.body as z.infer<typeof updateJudgeSchema>['body'];

        const existing = await db.judge.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Judge not found'));
        }

        if (body.email && body.email !== existing.email) {
            const conflict = await db.judge.findUnique({ where: { email: body.email } });
            if (conflict) return next(AppError.conflict('Email already in use'));
        }

        const data: Partial<{
            name: string;
            email: string;
            phoneNo: string;
            password: string;
            organization: string;
            designation: string;
        }> = {};
        if (body.name) data.name = body.name;
        if (body.email) data.email = body.email;
        if (body.phoneNo) data.phoneNo = body.phoneNo;
        if (body.password) data.password = await hashPassword(body.password);
        if (body.organization) data.organization = body.organization;
        if (body.designation) data.designation = body.designation;

        const updated = await db.judge.update({ where: { id }, data, include: { problemStatements: true } });
        sendSuccess(res, safeJudge(updated), 'Judge updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/judges/:id
 * Delete a judge — admin only.
 */
export const deleteJudge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const existing = await db.judge.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Judge not found'));
        }
        await db.judge.delete({ where: { id } });
        sendSuccess(res, null, 'Judge deleted successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/judges/my/problem-statements
 * Returns all problem statements assigned to the authenticated judge.
 */
export const getMyProblemStatements = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const judge = await db.judge.findUnique({
            where: { id: judgeId },
            include: {
                problemStatements: {
                    select: {
                        id: true,
                        psId: true,
                        title: true,
                        description: true,
                        document: true,
                        relatedOrganization: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
            },
        });
        if (!judge) return next(AppError.notFound('Judge not found'));
        sendSuccess(res, judge.problemStatements, 'Assigned problem statements retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/judges/my/teams
 * Returns all teams grouped under each problem statement assigned to the authenticated judge.
 */
export const getMyTeams = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const judge = await db.judge.findUnique({
            where: { id: judgeId },
            include: {
                problemStatements: {
                    select: {
                        id: true,
                        psId: true,
                        title: true,
                        teams: {
                            select: {
                                id: true,
                                teamId: true,
                                teamName: true,
                                collegeName: true,
                                collegeId: true,
                                participants: true,
                                createdAt: true,
                            },
                        },
                    },
                },
            },
        });
        if (!judge) return next(AppError.notFound('Judge not found'));
        sendSuccess(res, judge.problemStatements, 'Teams grouped by problem statement retrieved successfully');
    } catch (err) {
        next(err);
    }
};
