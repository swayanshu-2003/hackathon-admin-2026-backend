import { Router } from 'express';
import healthRouter from './health.routes';
import adminRouter from './admin.routes';
import judgeRouter from './judge.routes';
import problemStatementRouter from './problemStatement.routes';
import teamRouter from './team.routes';
import roundRouter from './round.routes';
import scoreRouter from './score.routes';
import resultRouter from './result.routes';

const router = Router();

router.use('/health', healthRouter);
router.use('/admin', adminRouter);
router.use('/judges', judgeRouter);
router.use('/problem-statements', problemStatementRouter);
router.use('/teams', teamRouter);
router.use('/rounds', roundRouter);
router.use('/scores', scoreRouter);
router.use('/results', resultRouter);

export default router;
