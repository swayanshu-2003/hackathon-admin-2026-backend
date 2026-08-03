import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    createRoundSchema,
    updateRoundSchema,
    roundIdParamSchema,
    createSubRoundSchema,
    updateSubRoundSchema,
    subRoundParamSchema,
    createCriteriaSchema,
    updateCriteriaSchema,
    criteriaIdParamSchema,
    createRound,
    listRounds,
    getRound,
    updateRound,
    activateRound,
    deleteRound,
    createSubRound,
    updateSubRound,
    deleteSubRound,
    createCriteria,
    updateCriteria,
    deleteCriteria,
} from '@/controllers/round.controller';

const router = Router();

// ── Read-only routes: accessible by any authenticated user (admin or judge) ──
router.get('/all', authenticate, listRounds);
router.get('/:id', authenticate, validate(roundIdParamSchema), getRound);

// All mutating routes require admin role
router.use(authenticate, requireRole('admin'));

// ── Round CRUD ────────────────────────────────────────────────────────────────
router.post('/create', validate(createRoundSchema), createRound);

// ── Criteria CRUD (fixed-segment routes placed before /:id wildcards) ─────────
router.put('/criteria/edit/:id', validate(updateCriteriaSchema), updateCriteria);
router.delete('/criteria/delete/:id', validate(criteriaIdParamSchema), deleteCriteria);

// ── Round edit / delete / activate ───────────────────────────────────────────
router.put('/edit/:id', validate(updateRoundSchema), updateRound);
router.delete('/delete/:id', validate(roundIdParamSchema), deleteRound);

// ── Sub-round CRUD ────────────────────────────────────────────────────────────
router.post('/:roundId/sub-rounds/create', validate(createSubRoundSchema), createSubRound);
router.put('/:roundId/sub-rounds/edit/:subRoundId', validate(updateSubRoundSchema), updateSubRound);
router.delete('/:roundId/sub-rounds/delete/:subRoundId', validate(subRoundParamSchema), deleteSubRound);

// ── Criteria under a sub-round ────────────────────────────────────────────────
router.post('/:roundId/sub-rounds/:subRoundId/criteria/create', validate(createCriteriaSchema), createCriteria);

// ── Round activate (parameterized — must be last to avoid shadowing) ──────────
router.put('/:id/activate', validate(roundIdParamSchema), activateRound);

export default router;
