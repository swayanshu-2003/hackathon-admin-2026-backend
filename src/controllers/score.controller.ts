import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db } from '@/config/database';
import { generateScoreId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const submitScoresSchema = z.object({
    body: z.object({
        teamId: z.string().min(1, 'Team ID is required'),
        subRoundId: z.string().min(1, 'Sub-round ID is required'),
        scores: z
            .array(
                z.object({
                    criteriaId: z.string().min(1, 'Criteria ID is required'),
                    marks: z.number().min(0, 'Marks cannot be negative'),
                    remarks: z.string().optional(),
                }),
            )
            .min(1, 'At least one score entry is required'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const subRoundTeamParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ subRoundId: z.string(), teamId: z.string() }),
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * POST /api/scores/submit
 * Judge submits (or updates) marks for all criteria in a sub-round for a team.
 * Resubmission for the same judge+team+criteria is handled as an update (upsert).
 */
export const submitScores = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const { teamId, subRoundId, scores } = req.body as z.infer<typeof submitScoresSchema>['body'];

        // Verify sub-round exists and load its criteria
        const subRound = await db.subRound.findUnique({
            where: { id: subRoundId },
            include: { criteria: true },
        });
        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        // Verify team exists
        const team = await db.team.findUnique({ where: { id: teamId } });
        if (!team) return next(AppError.notFound('Team not found'));

        // Verify judge is assigned to the team's problem statement
        const judge = await db.judge.findUnique({
            where: { id: judgeId },
            include: {
                problemStatements: { where: { id: team.problemStatementId } },
            },
        });
        if (!judge) return next(AppError.notFound('Judge not found'));
        if (judge.problemStatements.length === 0) {
            return next(AppError.forbidden('You are not assigned to this team\'s problem statement'));
        }

        // Build a look-up map for criteria in this sub-round
        const criteriaMap = new Map(subRound.criteria.map((c) => [c.id, c]));

        // Validate each score entry
        for (const s of scores) {
            const criteria = criteriaMap.get(s.criteriaId);
            if (!criteria) {
                return next(AppError.badRequest(`Criteria "${s.criteriaId}" does not belong to sub-round "${subRound.name}"`));
            }
            const max = criteria.maxMarks.toNumber();
            if (s.marks > max) {
                return next(AppError.badRequest(`Marks ${s.marks} exceeds max marks ${max} for criteria "${criteria.name}"`));
            }
        }

        // Upsert all scores in a single transaction
        const upserted = await db.$transaction(
            scores.map((s) =>
                db.score.upsert({
                    where: { judgeId_teamId_criteriaId: { judgeId, teamId, criteriaId: s.criteriaId } },
                    update: { marks: s.marks, remarks: s.remarks ?? null },
                    create: {
                        id: generateScoreId(),
                        judgeId,
                        teamId,
                        criteriaId: s.criteriaId,
                        marks: s.marks,
                        remarks: s.remarks ?? null,
                    },
                }),
            ),
        );

        sendSuccess(res, upserted, 'Scores submitted successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/scores/my-teams
 * Returns all teams that belong to the problem statements assigned to this judge.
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
                            include: { participants: true },
                        },
                    },
                },
            },
        });

        if (!judge) return next(AppError.notFound('Judge not found'));

        sendSuccess(res, judge.problemStatements, 'Assigned problem statements and teams retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/scores/my-teams/:psId?page=1&limit=10
 * Returns paginated teams for a specific problem statement assigned to this judge.
 * Deliberately omits college and mentor details — judges should not see those.
 */
export const getTeamsByPS = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const { psId } = req.params;
        const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '10'), 10) || 10));
        const skip = (page - 1) * limit;

        // Verify the judge is assigned to this problem statement
        const ps = await db.problemStatement.findUnique({
            where: { id: psId },
            include: { judges: { where: { id: judgeId }, select: { id: true } } },
        });
        if (!ps) return next(AppError.notFound('Problem statement not found'));
        if (ps.judges.length === 0) return next(AppError.forbidden('You are not assigned to this problem statement'));

        const [total, teams] = await Promise.all([
            db.team.count({ where: { problemStatementId: psId } }),
            db.team.findMany({
                where: { problemStatementId: psId },
                orderBy: { createdAt: 'asc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    teamId: true,
                    teamName: true,
                    createdAt: true,
                    participants: {
                        select: { id: true, name: true, email: true, regdNo: true, contactDetails: true, role: true },
                    },
                },
            }),
        ]);

        sendSuccess(res, { teams, total, page, limit, totalPages: Math.ceil(total / limit) }, 'Teams retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/scores/sub-round/:subRoundId/teams?psId=
 * Returns all teams for a problem statement with this judge's existing scores
 * for every criterion in the specified sub-round. Used by the scoring table UI.
 * Scores default to 0 when not yet submitted.
 */
export const getSubRoundTeamScores = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const { subRoundId } = req.params;
        const psId = String(req.query.psId ?? '');

        if (!psId) return next(AppError.badRequest('psId query parameter is required'));

        // Verify judge is assigned to this PS
        const ps = await db.problemStatement.findUnique({
            where: { id: psId },
            include: { judges: { where: { id: judgeId }, select: { id: true } } },
        });
        if (!ps) return next(AppError.notFound('Problem statement not found'));
        if (ps.judges.length === 0) return next(AppError.forbidden('You are not assigned to this problem statement'));

        // Load sub-round + criteria
        const subRound = await db.subRound.findUnique({
            where: { id: subRoundId },
            include: {
                round: { select: { id: true, name: true, isActive: true } },
                criteria: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        const criteriaIds = subRound.criteria.map((c) => c.id);

        // Load all teams for this PS + any scores already submitted by this judge
        const teams = await db.team.findMany({
            where: { problemStatementId: psId },
            orderBy: { createdAt: 'asc' },
            select: {
                id: true,
                teamId: true,
                teamName: true,
                scores: {
                    where: { judgeId, criteriaId: { in: criteriaIds } },
                    select: { criteriaId: true, marks: true, remarks: true },
                },
            },
        });

        // Shape the response: scores as a map { criteriaId → marks }
        const teamsWithScores = teams.map((t) => {
            const scoreMap: Record<string, number> = {};
            for (const c of subRound.criteria) scoreMap[c.id] = 0; // default 0
            for (const s of t.scores) scoreMap[s.criteriaId] = Number(s.marks);
            return {
                id: t.id,
                teamId: t.teamId,
                teamName: t.teamName,
                scores: scoreMap,
            };
        });

        sendSuccess(res, {
            subRound: {
                id: subRound.id,
                name: subRound.name,
                order: subRound.order,
                round: subRound.round,
            },
            criteria: subRound.criteria.map((c) => ({
                id: c.id,
                name: c.name,
                description: c.description,
                maxMarks: Number(c.maxMarks),
            })),
            teams: teamsWithScores,
        }, 'Sub-round team scores retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/scores/sub-round/:subRoundId/team/:teamId
 * Returns the criteria for a sub-round together with any existing scores this judge
 * has already submitted for the specified team — useful for the scoring form.
 */
export const getCriteriaWithScores = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const judgeId = req.user!.id;
        const { subRoundId, teamId } = req.params;

        const subRound = await db.subRound.findUnique({
            where: { id: subRoundId },
            include: {
                round: { select: { id: true, name: true } },
                criteria: {
                    orderBy: { createdAt: 'asc' },
                    include: {
                        scores: {
                            where: { judgeId, teamId },
                        },
                    },
                },
            },
        });

        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        sendSuccess(res, subRound, 'Criteria with scores retrieved successfully');
    } catch (err) {
        next(err);
    }
};
