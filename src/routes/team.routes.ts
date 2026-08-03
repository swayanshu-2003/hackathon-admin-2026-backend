import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    registerTeamSchema,
    teamIdParamSchema,
    listTeamsQuerySchema,
    registerTeam,
    listTeams,
    listTeamColleges,
    getTeam,
    deleteTeam,
} from '@/controllers/team.controller';

const router = Router();

// Public route — anyone can register a team
router.post('/register', validate(registerTeamSchema), registerTeam);

// Admin-only routes
router.use(authenticate, requireRole('admin'));
router.get('/all', validate(listTeamsQuerySchema), listTeams);
router.get('/colleges', listTeamColleges);
router.get('/:id', validate(teamIdParamSchema), getTeam);
router.delete('/delete/:id', validate(teamIdParamSchema), deleteTeam);

export default router;
