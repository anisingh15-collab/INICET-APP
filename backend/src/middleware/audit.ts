import { Request, Response, NextFunction } from 'express';
import { getFirestore, Timestamp } from '../config/firebase-admin';
import { config } from '../config/env';

interface AuditLogEntry {
  userId: string;
  action: string;
  method: string;
  path: string;
  statusCode: number;
  duration: number;
  ip: string | undefined;
  userAgent: string | undefined;
  timestamp: ReturnType<typeof Timestamp.now>;
  details?: Record<string, unknown>;
}

// Actions that should be logged with additional details
const DETAILED_ACTIONS = [
  '/api/anki/generate',
  '/api/chat/sessions',
  '/api/micro-crn/generate',
  '/api/e1p/generate',
];

export async function auditMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!config.enableAuditLogs) {
    next();
    return;
  }

  const startTime = Date.now();

  // Capture original end function
  const originalEnd = res.end;
  const originalJson = res.json;

  let responseBody: any;

  // Override json to capture response
  res.json = function(body: any) {
    responseBody = body;
    return originalJson.call(this, body);
  };

  // Override end to log after response
  res.end = function(this: Response, ...args: any[]) {
    const duration = Date.now() - startTime;

    // Log asynchronously - don't block response
    logAuditEntry(req, res, duration, responseBody).catch(err => {
      console.error('Failed to write audit log:', err);
    });

    return originalEnd.apply(this, args as any);
  };

  next();
}

async function logAuditEntry(
  req: Request,
  res: Response,
  duration: number,
  responseBody?: any
): Promise<void> {
  // Skip logging for certain paths
  const skipPaths = ['/health', '/api/analytics'];
  if (skipPaths.some(p => req.path.startsWith(p))) {
    return;
  }

  const userId = req.userId || 'anonymous';
  const shouldLogDetails = DETAILED_ACTIONS.some(a => req.path.includes(a));

  const entry: AuditLogEntry = {
    userId,
    action: `${req.method} ${req.path}`,
    method: req.method,
    path: req.path,
    statusCode: res.statusCode,
    duration,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    timestamp: Timestamp.now(),
  };

  // Add details for important actions
  if (shouldLogDetails && req.method !== 'GET') {
    entry.details = {
      bodyKeys: req.body ? Object.keys(req.body) : [],
      success: responseBody?.success,
    };

    // Log LLM usage if applicable
    if (responseBody?.tokenCount) {
      entry.details.tokenCount = responseBody.tokenCount;
    }
    if (responseBody?.llmProvider) {
      entry.details.llmProvider = responseBody.llmProvider;
    }
  }

  try {
    const db = getFirestore();
    await db.collection('auditLogs').add(entry);
  } catch (error) {
    // Don't throw - audit logging should never break the app
    console.error('Audit log write failed:', error);
  }
}

// Manual audit log function for specific events
export async function logAuditEvent(
  userId: string,
  action: string,
  details?: Record<string, unknown>
): Promise<void> {
  if (!config.enableAuditLogs) return;

  try {
    const db = getFirestore();
    await db.collection('auditLogs').add({
      userId,
      action,
      method: 'INTERNAL',
      path: '',
      statusCode: 0,
      duration: 0,
      timestamp: Timestamp.now(),
      details,
    });
  } catch (error) {
    console.error('Manual audit log failed:', error);
  }
}

export default auditMiddleware;
