import { Router } from 'express';
import { validate } from '@/middlewares/validate';
import { authenticate, requireRole } from '@/middlewares/auth';
import {
    createFirstAdminSchema,
    loginSchema,
    createAdminSchema,
    updateAdminSchema,
    adminIdParamSchema,
    createFirstAdmin,
    loginAdmin,
    listAdmins,
    createAdmin,
    updateAdmin,
    deleteAdmin,
} from '@/controllers/admin.controller';

const router = Router();

// Public routes
router.post('/create-first-admin', validate(createFirstAdminSchema), createFirstAdmin);
router.post('/login', validate(loginSchema), loginAdmin);

// Admin-only routes
router.use(authenticate, requireRole('admin'));
router.get('/all', listAdmins);
router.post('/create-admin', validate(createAdminSchema), createAdmin);
router.put('/edit/:id', validate(updateAdminSchema), updateAdmin);
router.delete('/delete/:id', validate(adminIdParamSchema), deleteAdmin);

export default router;
