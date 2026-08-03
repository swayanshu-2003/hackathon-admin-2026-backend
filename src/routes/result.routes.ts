import { Router } from 'express';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    getRoundResults,
    getTeamRoundResult,
    getSubRoundResultsTable,
    getSubRoundResults,
} from '@/controllers/result.controller';

const router = Router();

// All result routes are admin-only
router.use(authenticate, requireRole('admin'));

router.get('/round/:roundId', getRoundResults);
router.get('/round/:roundId/team/:teamId', getTeamRoundResult);
router.get('/sub-round/:subRoundId/table', getSubRoundResultsTable);
router.get('/sub-round/:subRoundId', getSubRoundResults);

export default router;
