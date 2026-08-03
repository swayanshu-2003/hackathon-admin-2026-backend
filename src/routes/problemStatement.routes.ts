import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    createProblemStatementSchema,
    updateProblemStatementSchema,
    problemStatementIdParamSchema,
    assignJudgeSchema,
    unassignJudgeParamSchema,
    listProblemStatements,
    createProblemStatement,
    updateProblemStatement,
    deleteProblemStatement,
    assignJudge,
    unassignJudge,
} from '@/controllers/problemStatement.controller';

const router = Router();

// All routes require admin authentication
router.use(authenticate, requireRole('admin'));

router.get('/all', listProblemStatements);
router.post('/create', validate(createProblemStatementSchema), createProblemStatement);
router.put('/edit/:id', validate(updateProblemStatementSchema), updateProblemStatement);
router.delete('/delete/:id', validate(problemStatementIdParamSchema), deleteProblemStatement);
router.post('/assign-judge/:id', validate(assignJudgeSchema), assignJudge);
router.delete('/unassign/:id/judges/:judgeId', validate(unassignJudgeParamSchema), unassignJudge);

export default router;
