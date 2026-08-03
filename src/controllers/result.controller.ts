import { Request, Response, NextFunction } from 'express';
import { db } from '@/config/database';
import { AppError } from '@/utils/AppError';
import { sendSuccess } from '@/utils/response';

// ─── Types ──────────────────────────────────────────────────────────────────

interface CriteriaScore {
    criteriaId: string;
    criteriaName: string;
    maxMarks: number;
    marks: number;
    remarks: string | null;
}

interface JudgeResult {
    judge: { id: string; name: string };
    criteria: CriteriaScore[];
    subtotal: number;
}

interface SubRoundResult {
    subRound: { id: string; name: string; order: number };
    maxPossible: number;
    judges: JudgeResult[];
    averageSubtotal: number;
}

interface TeamResult {
    team: { id: string; teamId: string; teamName: string; collegeName: string };
    maxPossible: number;
    averageGrandTotal: number;
    subRounds: SubRoundResult[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const avg = (values: number[]): number =>
    values.length === 0 ? 0 : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * GET /api/results/round/:roundId
 * Aggregated scores for every team in a round, grouped by sub-round and judge.
 * Teams sorted by average grand total descending (leaderboard order).
 */
export const getRoundResults = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { roundId } = req.params;

        const round = await db.evaluationRound.findUnique({
            where: { id: roundId },
            include: {
                subRounds: {
                    orderBy: { order: 'asc' },
                    include: { criteria: true },
                },
            },
        });
        if (!round) return next(AppError.notFound('Evaluation round not found'));

        const scores = await db.score.findMany({
            where: { criteria: { subRound: { roundId } } },
            include: {
                team: { select: { id: true, teamId: true, teamName: true, collegeName: true } },
                judge: { select: { id: true, name: true } },
                criteria: {
                    include: { subRound: { select: { id: true, name: true, order: true } } },
                },
            },
        });

        // Build max-possible per sub-round from round data
        const subRoundMaxMap = new Map<string, number>();
        for (const sr of round.subRounds) {
            subRoundMaxMap.set(sr.id, sr.criteria.reduce((s, c) => s + c.maxMarks.toNumber(), 0));
        }
        const totalMaxPossible = Array.from(subRoundMaxMap.values()).reduce((s, v) => s + v, 0);

        // Group: team → subRound → judge → criteriaScores
        const teamMap = new Map<string, {
            team: { id: string; teamId: string; teamName: string; collegeName: string };
            subRoundMap: Map<string, {
                subRound: { id: string; name: string; order: number };
                judgeMap: Map<string, { judge: { id: string; name: string }; criteriaScores: CriteriaScore[] }>;
            }>;
        }>();

        for (const score of scores) {
            if (!teamMap.has(score.teamId)) {
                teamMap.set(score.teamId, { team: score.team, subRoundMap: new Map() });
            }
            const teamEntry = teamMap.get(score.teamId)!;

            const srId = score.criteria.subRound.id;
            if (!teamEntry.subRoundMap.has(srId)) {
                teamEntry.subRoundMap.set(srId, { subRound: score.criteria.subRound, judgeMap: new Map() });
            }
            const srEntry = teamEntry.subRoundMap.get(srId)!;

            if (!srEntry.judgeMap.has(score.judgeId)) {
                srEntry.judgeMap.set(score.judgeId, { judge: score.judge, criteriaScores: [] });
            }
            srEntry.judgeMap.get(score.judgeId)!.criteriaScores.push({
                criteriaId: score.criteriaId,
                criteriaName: score.criteria.name,
                maxMarks: score.criteria.maxMarks.toNumber(),
                marks: score.marks.toNumber(),
                remarks: score.remarks,
            });
        }

        // Flatten into result array
        const results: TeamResult[] = Array.from(teamMap.values())
            .map(({ team, subRoundMap }) => {
                const subRoundsResult: SubRoundResult[] = Array.from(subRoundMap.values())
                    .sort((a, b) => a.subRound.order - b.subRound.order)
                    .map(({ subRound, judgeMap }) => {
                        const judges: JudgeResult[] = Array.from(judgeMap.values()).map(({ judge, criteriaScores }) => ({
                            judge,
                            criteria: criteriaScores,
                            subtotal: criteriaScores.reduce((s, c) => s + c.marks, 0),
                        }));
                        return {
                            subRound,
                            maxPossible: subRoundMaxMap.get(subRound.id) ?? 0,
                            judges,
                            averageSubtotal: avg(judges.map((j) => j.subtotal)),
                        };
                    });

                const averageGrandTotal = avg(subRoundsResult.map((sr) => sr.averageSubtotal));

                return { team, maxPossible: totalMaxPossible, averageGrandTotal, subRounds: subRoundsResult };
            })
            .sort((a, b) => b.averageGrandTotal - a.averageGrandTotal);

        sendSuccess(
            res,
            { round: { id: round.id, name: round.name, order: round.order, isActive: round.isActive }, results },
            'Round results retrieved successfully',
        );
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/results/round/:roundId/team/:teamId
 * Full score breakdown for one team across all sub-rounds of a round.
 */
export const getTeamRoundResult = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { roundId, teamId } = req.params;

        const round = await db.evaluationRound.findUnique({
            where: { id: roundId },
            select: { id: true, name: true, order: true, isActive: true },
        });
        if (!round) return next(AppError.notFound('Evaluation round not found'));

        const team = await db.team.findUnique({
            where: { id: teamId },
            select: { id: true, teamId: true, teamName: true, collegeName: true },
        });
        if (!team) return next(AppError.notFound('Team not found'));

        const scores = await db.score.findMany({
            where: { teamId, criteria: { subRound: { roundId } } },
            include: {
                judge: { select: { id: true, name: true } },
                criteria: {
                    include: { subRound: { select: { id: true, name: true, order: true } } },
                },
            },
            orderBy: { submittedAt: 'asc' },
        });

        // Group: subRound → judge → criteriaScores
        const subRoundMap = new Map<string, {
            subRound: { id: string; name: string; order: number };
            judgeMap: Map<string, { judge: { id: string; name: string }; criteriaScores: CriteriaScore[] }>;
        }>();

        for (const score of scores) {
            const srId = score.criteria.subRound.id;
            if (!subRoundMap.has(srId)) {
                subRoundMap.set(srId, { subRound: score.criteria.subRound, judgeMap: new Map() });
            }
            const srEntry = subRoundMap.get(srId)!;

            if (!srEntry.judgeMap.has(score.judgeId)) {
                srEntry.judgeMap.set(score.judgeId, { judge: score.judge, criteriaScores: [] });
            }
            srEntry.judgeMap.get(score.judgeId)!.criteriaScores.push({
                criteriaId: score.criteriaId,
                criteriaName: score.criteria.name,
                maxMarks: score.criteria.maxMarks.toNumber(),
                marks: score.marks.toNumber(),
                remarks: score.remarks,
            });
        }

        const subRoundsResult = Array.from(subRoundMap.values())
            .sort((a, b) => a.subRound.order - b.subRound.order)
            .map(({ subRound, judgeMap }) => {
                const judges: JudgeResult[] = Array.from(judgeMap.values()).map(({ judge, criteriaScores }) => ({
                    judge,
                    criteria: criteriaScores,
                    subtotal: criteriaScores.reduce((s, c) => s + c.marks, 0),
                }));
                return {
                    subRound,
                    judges,
                    averageSubtotal: avg(judges.map((j) => j.subtotal)),
                };
            });

        const averageGrandTotal = avg(subRoundsResult.map((sr) => sr.averageSubtotal));

        sendSuccess(res, { round, team, averageGrandTotal, subRounds: subRoundsResult }, 'Team round result retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/results/sub-round/:subRoundId/table?psId=
 * Admin-facing flat table: all teams for a PS with averaged scores per criterion across all judges.
 * Teams with no scores get 0 for each criterion.
 * Returns same shape as the judge's getSubRoundTeamScores for reuse on the frontend.
 */
export const getSubRoundResultsTable = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { subRoundId } = req.params;
        const psId = String(req.query.psId ?? '');
        if (!psId) return next(AppError.badRequest('psId query parameter is required'));

        const [subRound, teams] = await Promise.all([
            db.subRound.findUnique({
                where: { id: subRoundId },
                include: {
                    criteria: { orderBy: { createdAt: 'asc' } },
                    round: { select: { id: true, name: true, isActive: true } },
                },
            }),
            db.team.findMany({
                where: { problemStatementId: psId },
                orderBy: { createdAt: 'asc' },
                select: {
                    id: true, teamId: true, teamName: true,
                    scores: {
                        where: { criteria: { subRoundId } },
                        select: { judgeId: true, criteriaId: true, marks: true },
                    },
                },
            }),
        ]);

        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        const criteria = subRound.criteria.map((c) => ({
            id: c.id, name: c.name, description: c.description, maxMarks: c.maxMarks.toNumber(),
        }));

        // Average marks per team per criterion across all judges
        const teamsWithScores = teams.map((t) => {
            // group: criteriaId → marks[]
            const grouped: Record<string, number[]> = {};
            for (const s of t.scores) {
                if (!grouped[s.criteriaId]) grouped[s.criteriaId] = [];
                grouped[s.criteriaId].push(s.marks.toNumber());
            }
            const scores: Record<string, number> = {};
            for (const c of subRound.criteria) {
                const vals = grouped[c.id] ?? [];
                scores[c.id] = vals.length === 0 ? 0 : Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
            }
            return { id: t.id, teamId: t.teamId, teamName: t.teamName, scores };
        });

        sendSuccess(res, {
            subRound: { id: subRound.id, name: subRound.name, order: subRound.order, round: subRound.round },
            criteria,
            teams: teamsWithScores,
        }, 'Sub-round results table retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/results/sub-round/:subRoundId
 * Scores for every team within a specific sub-round. Sorted by average descending.
 */
export const getSubRoundResults = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { subRoundId } = req.params;

        const subRound = await db.subRound.findUnique({
            where: { id: subRoundId },
            include: {
                criteria: true,
                round: { select: { id: true, name: true } },
            },
        });
        if (!subRound) return next(AppError.notFound('Sub-round not found'));

        const scores = await db.score.findMany({
            where: { criteria: { subRoundId } },
            include: {
                team: { select: { id: true, teamId: true, teamName: true, collegeName: true } },
                judge: { select: { id: true, name: true } },
                criteria: { select: { id: true, name: true, maxMarks: true } },
            },
        });

        const maxPossible = subRound.criteria.reduce((s, c) => s + c.maxMarks.toNumber(), 0);

        // Group: team → judge → criteriaScores
        const teamMap = new Map<string, {
            team: { id: string; teamId: string; teamName: string; collegeName: string };
            judgeMap: Map<string, { judge: { id: string; name: string }; criteriaScores: CriteriaScore[] }>;
        }>();

        for (const score of scores) {
            if (!teamMap.has(score.teamId)) {
                teamMap.set(score.teamId, { team: score.team, judgeMap: new Map() });
            }
            const teamEntry = teamMap.get(score.teamId)!;

            if (!teamEntry.judgeMap.has(score.judgeId)) {
                teamEntry.judgeMap.set(score.judgeId, { judge: score.judge, criteriaScores: [] });
            }
            teamEntry.judgeMap.get(score.judgeId)!.criteriaScores.push({
                criteriaId: score.criteriaId,
                criteriaName: score.criteria.name,
                maxMarks: score.criteria.maxMarks.toNumber(),
                marks: score.marks.toNumber(),
                remarks: score.remarks,
            });
        }

        const results = Array.from(teamMap.values())
            .map(({ team, judgeMap }) => {
                const judges: JudgeResult[] = Array.from(judgeMap.values()).map(({ judge, criteriaScores }) => ({
                    judge,
                    criteria: criteriaScores,
                    subtotal: criteriaScores.reduce((s, c) => s + c.marks, 0),
                }));
                return {
                    team,
                    judges,
                    averageSubtotal: avg(judges.map((j) => j.subtotal)),
                };
            })
            .sort((a, b) => b.averageSubtotal - a.averageSubtotal);

        sendSuccess(
            res,
            { subRound: { id: subRound.id, name: subRound.name, round: subRound.round }, maxPossible, results },
            'Sub-round results retrieved successfully',
        );
    } catch (err) {
        next(err);
    }
};
