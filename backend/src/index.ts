import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

// Import config first to ensure env is loaded
import { config, validateLLMConfig } from './config/env';
import { initializeFirebaseAdmin } from './config/firebase-admin';
import { errorHandler } from './middleware/errorHandler';
import { authMiddleware } from './middleware/auth';
import { rateLimiter } from './middleware/rateLimit';
import { auditMiddleware } from './middleware/audit';

// Routes
import topicsRouter from './routes/topics';
import qbankRouter from './routes/qbank';
import ankiRouter from './routes/anki';
import ankiConnectRouter from './routes/ankiConnect';
import chatRouter from './routes/chat';
import testsRouter from './routes/tests';
import analyticsRouter from './routes/analytics';
import microCrnRouter from './routes/microCrn';
import e1pRouter from './routes/e1p';
import scheduleRouter from './routes/schedule';
import scheduleChatRouter from './routes/schedule-chat';

// Initialize Firebase Admin and validate LLM config
initializeFirebaseAdmin();
validateLLMConfig();

const app = express();
const PORT = config.port;

// Security middleware
app.use(helmet());

// CORS - support multiple origins for production
const allowedOrigins = [
  config.frontendUrl,
  'http://localhost:3000',
  'http://localhost:3001',
  // Add your Vercel deployment URLs here
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);

    // Check if origin is allowed or matches Vercel pattern
    if (allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.inicet-prep.app')) {
      return callback(null, true);
    }

    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));

// Rate limiting
app.use(rateLimiter);

// Health check (no auth required)
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Auth middleware for all /api routes
app.use('/api', authMiddleware);

// Audit logging
app.use('/api', auditMiddleware);

// API Routes
app.use('/api/topics', topicsRouter);
app.use('/api/qbank', qbankRouter);
app.use('/api/anki', ankiRouter);
app.use('/api/anki-connect', ankiConnectRouter);
app.use('/api/chat', chatRouter);
app.use('/api/tests', testsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/micro-crn', microCrnRouter);
app.use('/api/e1p', e1pRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/schedule-chat', scheduleChatRouter);

// Global error handler
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log(`🚀 INI-CET Prep API running on port ${PORT}`);
  console.log(`📊 Environment: ${config.nodeEnv}`);
});

export default app;
