import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    submitScoresSchema,
    subRoundTeamParamSchema,
    submitScores,
    getMyTeams,
    getTeamsByPS,
    getSubRoundTeamScores,
    getCriteriaWithScores,
} from '@/controllers/score.controller';

const router = Router();

// All scoring routes require judge authentication
router.use(authenticate, requireRole('judge'));

router.post('/submit', validate(submitScoresSchema), submitScores);
router.get('/my-teams', getMyTeams);
router.get('/my-teams/:psId', getTeamsByPS);
router.get('/sub-round/:subRoundId/teams', getSubRoundTeamScores);
router.get('/sub-round/:subRoundId/team/:teamId', validate(subRoundTeamParamSchema), getCriteriaWithScores);

export default router;
