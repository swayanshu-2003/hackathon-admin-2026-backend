import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db } from '@/config/database';
import { generateTeamId, generateParticipantId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess, sendCreated } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

const participantSchema = z.object({
    name: z.string().min(1, 'Participant name is required'),
    email: z.string().email('Invalid participant email'),
    regdNo: z.string().min(1, 'Registration number is required'),
    contactDetails: z.string().min(1, 'Contact details are required'),
    role: z.enum(['PARTICIPANT', 'TEAM_LEAD']),
});

export const registerTeamSchema = z.object({
    body: z
        .object({
            teamName: z.string().min(1, 'Team name is required'),
            collegeId: z.string().optional(),
            collegeName: z.string().min(1, 'College name is required'),
            psId: z.string().min(1, 'Problem statement PS ID is required'),
            participants: z
                .array(participantSchema)
                .min(3, 'Team must have at least 3 participants')
                .max(6, 'Team can have at most 6 participants'),
            mentorName: z.string().min(1, 'Mentor name is required'),
            mentorEmail: z.string().email('Invalid mentor email'),
            mentorWhatsapp: z.string().min(1, 'Mentor WhatsApp number is required'),
            mentorPhone: z.string().min(1, 'Mentor phone number is required'),
            mentorDepartment: z.string().min(1, 'Mentor department is required'),
            mentorDesignation: z.string().min(1, 'Mentor designation is required'),
        })
        .refine(
            (data) => data.participants.filter((p) => p.role === 'TEAM_LEAD').length === 1,
            { message: 'Team must have exactly one team lead', path: ['participants'] },
        ),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const teamIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const listTeamsQuerySchema = z.object({
    body: z.object({}).optional(),
    query: z.object({
        psId: z.string().optional(),
        college: z.string().optional(),
        search: z.string().optional(),
        page: z.string().optional(),
        pageSize: z.string().optional(),
    }).optional(),
    params: z.object({}).optional(),
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * POST /api/teams/register
 * Public — anyone can register a team.
 */
export const registerTeam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const {
            teamName,
            collegeId,
            collegeName,
            psId,
            participants,
            mentorName,
            mentorEmail,
            mentorWhatsapp,
            mentorPhone,
            mentorDepartment,
            mentorDesignation,
        } = req.body as z.infer<typeof registerTeamSchema>['body'];

        const team = await db.$transaction(async (tx) => {
            const ps = await tx.problemStatement.findUnique({ where: { psId } });
            if (!ps) throw AppError.notFound(`Problem statement with PS ID "${psId}" not found`);

            const count = await tx.team.count({ where: { problemStatementId: ps.id } });
            const year = String(new Date().getFullYear()).slice(-2);
            const generatedTeamId = `BH${year}${ps.psId}T${String(count + 1).padStart(3, '0')}`;

            return tx.team.create({
                data: {
                    id: generateTeamId(),
                    teamId: generatedTeamId,
                    teamName,
                    collegeId: collegeId ?? null,
                    collegeName,
                    problemStatementId: ps.id,
                    mentorName,
                    mentorEmail,
                    mentorWhatsapp,
                    mentorPhone,
                    mentorDepartment,
                    mentorDesignation,
                    participants: {
                        create: participants.map((p) => ({
                            id: generateParticipantId(),
                            name: p.name,
                            email: p.email,
                            regdNo: p.regdNo,
                            contactDetails: p.contactDetails,
                            role: p.role,
                        })),
                    },
                },
                include: {
                    participants: true,
                    problemStatement: { select: { id: true, psId: true, title: true } },
                },
            });
        });

        sendCreated(res, team, 'Team registered successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/teams/all
 * Admin only — list teams with optional filters, search, and pagination.
 * Query params:
 *   psId      – filter by problem statement psId (e.g. "PS01")
 *   college   – filter by college name (partial, case-insensitive)
 *   search    – search team name, mentor name, or participant name
 *   page      – page number (default 1)
 *   pageSize  – rows per page (default 10, max 100)
 */
export const listTeams = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { psId, college, search, page = '1', pageSize = '10' } = (req.query ?? {}) as {
            psId?: string;
            college?: string;
            search?: string;
            page?: string;
            pageSize?: string;
        };

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 10));
        const skip = (pageNum - 1) * pageSizeNum;

        const where: Prisma.TeamWhereInput = {};

        if (psId) {
            where.problemStatement = { psId };
        }

        if (college) {
            where.collegeName = { contains: college };
        }

        if (search) {
            const searchOr: Prisma.TeamWhereInput[] = [
                { teamName: { contains: search } },
                { mentorName: { contains: search } },
                { participants: { some: { name: { contains: search } } } },
            ];
            // Combine with existing psId / college filters via AND
            if (Object.keys(where).length > 0) {
                where.AND = searchOr.map((cond) => ({ ...where, ...cond }));
                delete where.teamName;
                delete where.mentorName;
                delete where.participants;
                // Reconstruct: keep psId/college filters AND search
                const baseWhere: Prisma.TeamWhereInput = {};
                if (psId) baseWhere.problemStatement = { psId };
                if (college) baseWhere.collegeName = { contains: college };
                where.AND = undefined;
                Object.assign(where, baseWhere);
                where.OR = searchOr;
            } else {
                where.OR = searchOr;
            }
        }

        const [total, teams] = await db.$transaction([
            db.team.count({ where }),
            db.team.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip,
                take: pageSizeNum,
                include: {
                    participants: true,
                    problemStatement: { select: { id: true, psId: true, title: true } },
                },
            }),
        ]);

        const totalPages = Math.max(1, Math.ceil(total / pageSizeNum));

        sendSuccess(
            res,
            { teams, total, page: pageNum, pageSize: pageSizeNum, totalPages },
            'Teams retrieved successfully',
        );
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/teams/colleges
 * Admin only — list all distinct college names (for filter dropdown).
 */
export const listTeamColleges = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const results = await db.team.findMany({
            select: { collegeName: true },
            distinct: ['collegeName'],
            orderBy: { collegeName: 'asc' },
        });
        const colleges = results.map((r) => r.collegeName);
        sendSuccess(res, colleges, 'Colleges retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/teams/:id
 * Admin only — get a single team by internal id.
 */
export const getTeam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const team = await db.team.findUnique({
            where: { id: req.params.id },
            include: {
                participants: true,
                problemStatement: { select: { id: true, psId: true, title: true } },
            },
        });
        if (!team) return next(AppError.notFound('Team not found'));
        sendSuccess(res, team, 'Team retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/teams/:id
 * Admin only — delete a team and its participants.
 */
export const deleteTeam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const existing = await db.team.findUnique({ where: { id: req.params.id } });
        if (!existing) return next(AppError.notFound('Team not found'));
        // Participants cascade-delete via relation; handled by Prisma with onDelete
        await db.participant.deleteMany({ where: { teamId: existing.id } });
        await db.team.delete({ where: { id: existing.id } });
        sendSuccess(res, null, 'Team deleted successfully');
    } catch (err) {
        next(err);
    }
};
