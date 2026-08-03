import { randomUUID } from 'crypto';

export const generateAdminId = (): string => `admin_${randomUUID()}`;
export const generateJudgeId = (): string => `judge_${randomUUID()}`;
export const generateProblemStatementId = (): string => `ps_${randomUUID()}`;
export const generateTeamId = (): string => `team_${randomUUID()}`;
export const generateParticipantId = (): string => `participant_${randomUUID()}`;
export const generateRoundId = (): string => `round_${randomUUID()}`;
export const generateSubRoundId = (): string => `subrnd_${randomUUID()}`;
export const generateCriteriaId = (): string => `criteria_${randomUUID()}`;
export const generateScoreId = (): string => `score_${randomUUID()}`;
