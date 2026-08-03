import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    loginJudgeSchema,
    createJudgeSchema,
    updateJudgeSchema,
    judgeIdParamSchema,
    loginJudge,
    listJudges,
    createJudge,
    updateJudge,
    deleteJudge,
    getMyProblemStatements,
    getMyTeams,
} from '@/controllers/judge.controller';

const router = Router();

// Public routes
router.post('/login', validate(loginJudgeSchema), loginJudge);

// Judge-facing routes
router.get('/my/problem-statements', authenticate, requireRole('judge'), getMyProblemStatements);
router.get('/my/teams', authenticate, requireRole('judge'), getMyTeams);

// Admin-only routes
router.use(authenticate, requireRole('admin'));
router.get('/all', listJudges);
router.post('/create', validate(createJudgeSchema), createJudge);
router.put('/edit/:id', validate(updateJudgeSchema), updateJudge);
router.delete('/delete/:id', validate(judgeIdParamSchema), deleteJudge);

export default router;
