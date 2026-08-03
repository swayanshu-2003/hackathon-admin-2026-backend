import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { StatusCodes } from 'http-status-codes';
import { db } from '@/config/database';
import { hashPassword, comparePassword } from '@/utils/hash';
import { signToken } from '@/utils/jwt';
import { generateAdminId } from '@/utils/generateId';
import { AppError } from '@/utils/AppError';
import { sendSuccess, sendCreated } from '@/utils/response';

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const createFirstAdminSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Name is required'),
        userId: z.string().min(3, 'User ID must be at least 3 characters'),
        password: z.string().min(6, 'Password must be at least 6 characters'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const loginSchema = z.object({
    body: z.object({
        userId: z.string().min(1, 'User ID is required'),
        password: z.string().min(1, 'Password is required'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const createAdminSchema = z.object({
    body: z.object({
        name: z.string().min(1, 'Name is required'),
        userId: z.string().min(3, 'User ID must be at least 3 characters'),
        password: z.string().min(6, 'Password must be at least 6 characters'),
    }),
    query: z.object({}).optional(),
    params: z.object({}).optional(),
});

export const updateAdminSchema = z.object({
    body: z.object({
        name: z.string().min(1).optional(),
        userId: z.string().min(3).optional(),
        password: z.string().min(6).optional(),
    }),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

export const adminIdParamSchema = z.object({
    body: z.object({}).optional(),
    query: z.object({}).optional(),
    params: z.object({ id: z.string() }),
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const safeAdmin = (admin: { id: string; name: string; userId: string; createdAt: Date; updatedAt: Date }) => ({
    id: admin.id,
    name: admin.name,
    userId: admin.userId,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
});

// ─── Controllers ─────────────────────────────────────────────────────────────

/**
 * POST /api/admins/create-first
 * Creates the very first admin — no auth required.
 * Returns 409 if any admin already exists.
 */
export const createFirstAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const existing = await db.admin.count();
        if (existing > 0) {
            return next(new AppError('An admin already exists. Use the authenticated endpoint to add more admins.', StatusCodes.CONFLICT));
        }

        const { name, userId, password } = req.body as z.infer<typeof createFirstAdminSchema>['body'];
        const hashed = await hashPassword(password);
        const admin = await db.admin.create({ data: { id: generateAdminId(), name, userId, password: hashed } });
        const token = signToken({ id: admin.id, role: 'admin' });

        sendCreated(res, { admin: safeAdmin(admin), token }, 'First admin created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/admins/login
 */
export const loginAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { userId, password } = req.body as z.infer<typeof loginSchema>['body'];
        const admin = await db.admin.findUnique({ where: { userId } });
        if (!admin || !(await comparePassword(password, admin.password))) {
            return next(AppError.unauthorized('Invalid credentials'));
        }
        const token = signToken({ id: admin.id, role: 'admin' });
        sendSuccess(res, { admin: safeAdmin(admin), token }, 'Login successful');
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/admins
 * List all admins — admin only.
 */
export const listAdmins = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const admins = await db.admin.findMany({ orderBy: { createdAt: 'desc' } });
        sendSuccess(res, admins.map(safeAdmin), 'Admins retrieved successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/admins
 * Add a new admin — admin only.
 */
export const createAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { name, userId, password } = req.body as z.infer<typeof createAdminSchema>['body'];
        const exists = await db.admin.findUnique({ where: { userId } });
        if (exists) {
            return next(AppError.conflict('User ID already taken'));
        }
        const hashed = await hashPassword(password);
        const admin = await db.admin.create({ data: { id: generateAdminId(), name, userId, password: hashed } });
        sendCreated(res, safeAdmin(admin), 'Admin created successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/admins/:id
 * Edit an admin — admin only.
 */
export const updateAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const body = req.body as z.infer<typeof updateAdminSchema>['body'];

        const existing = await db.admin.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Admin not found'));
        }

        if (body.userId && body.userId !== existing.userId) {
            const conflict = await db.admin.findUnique({ where: { userId: body.userId } });
            if (conflict) return next(AppError.conflict('User ID already taken'));
        }

        const data: { name?: string; userId?: string; password?: string } = {};
        if (body.name) data.name = body.name;
        if (body.userId) data.userId = body.userId;
        if (body.password) data.password = await hashPassword(body.password);

        const updated = await db.admin.update({ where: { id }, data });
        sendSuccess(res, safeAdmin(updated), 'Admin updated successfully');
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/admins/:id
 * Delete an admin — admin only.
 */
export const deleteAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const id = req.params.id;
        const existing = await db.admin.findUnique({ where: { id } });
        if (!existing) {
            return next(AppError.notFound('Admin not found'));
        }
        await db.admin.delete({ where: { id } });
        sendSuccess(res, null, 'Admin deleted successfully');
    } catch (err) {
        next(err);
    }
};
