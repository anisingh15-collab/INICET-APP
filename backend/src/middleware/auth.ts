import { Request, Response, NextFunction } from 'express';
import { getAuth, dbUtils } from '../config/firebase-admin';

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: any;
      userId?: string;
    }
  }
}

// Check if using mock database - evaluated at runtime
function useMock(): boolean {
  return process.env.USE_MOCK_DB === 'true' || !process.env.FIREBASE_PROJECT_ID;
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // In mock mode, use demo user
    if (useMock()) {
      const demoUserId = dbUtils.getDemoUserId();
      req.userId = demoUserId;
      req.user = { uid: demoUserId, email: 'demo@inicet.app' };
      next();
      return;
    }

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: 'Missing or invalid authorization header',
      });
      return;
    }

    const idToken = authHeader.split('Bearer ')[1];

    if (!idToken) {
      res.status(401).json({
        success: false,
        error: 'Missing token',
      });
      return;
    }

    // Verify the token
    const decodedToken = await getAuth().verifyIdToken(idToken);
    
    // Attach user info to request
    req.user = decodedToken;
    req.userId = decodedToken.uid;

    next();
  } catch (error) {
    console.error('Auth error:', error);
    
    // Handle specific Firebase auth errors
    if (error instanceof Error) {
      if (error.message.includes('expired')) {
        res.status(401).json({
          success: false,
          error: 'Token expired. Please sign in again.',
        });
        return;
      }
      if (error.message.includes('revoked')) {
        res.status(401).json({
          success: false,
          error: 'Token revoked. Please sign in again.',
        });
        return;
      }
    }

    res.status(401).json({
      success: false,
      error: 'Invalid token',
    });
  }
}

// Optional auth middleware - allows unauthenticated requests
export async function optionalAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // In mock mode, use demo user
    if (useMock()) {
      const demoUserId = dbUtils.getDemoUserId();
      req.userId = demoUserId;
      req.user = { uid: demoUserId, email: 'demo@inicet.app' };
      next();
      return;
    }

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const idToken = authHeader.split('Bearer ')[1];

    if (!idToken) {
      next();
      return;
    }

    const decodedToken = await getAuth().verifyIdToken(idToken);
    req.user = decodedToken;
    req.userId = decodedToken.uid;

    next();
  } catch (error) {
    // Continue without auth on error
    next();
  }
}

export default authMiddleware;
