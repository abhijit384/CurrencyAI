import type { NextFunction, Request, Response } from 'express';
import { authService } from '../services/authService.js';
declare global { namespace Express { interface Request { userId?: string } } }
export async function requireAuth(req: Request, res: Response, next: NextFunction) { const value = req.header('Authorization'); if (!value?.startsWith('Bearer ')) return res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Please sign in.' }); try { req.userId = await authService.verify(value.slice(7)); next(); } catch (error) { if ((error as { status?: number }).status === 503) return next(error); return res.status(401).json({ code: 'INVALID_TOKEN', message: 'Your session has expired. Please sign in again.' }); } }
