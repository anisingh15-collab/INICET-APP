import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load .env from multiple locations
// When running from backend workspace: cwd is backend, .env is in backend
// When running from root: cwd is root, need to check backend/.env and .env

const cwd = process.cwd();

// Possible .env locations in order of priority
const envPaths = [
  path.join(cwd, '.env'),                    // Current directory
  path.join(cwd, 'backend', '.env'),         // When running from root
  path.join(cwd, '..', '.env'),              // When running from backend, check parent
];

// Find and load the first .env that exists
for (const envPath of envPaths) {
  if (fs.existsSync(envPath)) {
    console.log(`📁 Loading env from: ${envPath}`);
    // Use override: true to replace empty/existing env vars from shell
    const result = dotenv.config({ path: envPath, override: true });
    if (result.error) {
      console.error('Error loading .env:', result.error);
    } else {
      console.log(`📁 Loaded ANTHROPIC_API_KEY: ${process.env.ANTHROPIC_API_KEY ? 'present' : 'missing'}`);
    }
    break;
  }
}

interface EnvConfig {
  // Server
  nodeEnv: string;
  port: number;
  frontendUrl: string;

  // Firebase
  firebaseProjectId: string;
  firebaseServiceAccount?: string;

  // LLM Providers
  openaiApiKey?: string;
  anthropicApiKey?: string;
  geminiApiKey?: string;
  defaultLlmProvider: 'openai' | 'anthropic' | 'gemini';

  // Rate Limiting
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  llmRateLimitPerMinute: number;

  // Features
  enableAuditLogs: boolean;
}

function optionalEnv(name: string, defaultValue: string = ''): string {
  return process.env[name] || defaultValue;
}

function numberEnv(name: string, defaultValue: number): number {
  const value = process.env[name];
  return value ? parseInt(value, 10) : defaultValue;
}

function booleanEnv(name: string, defaultValue: boolean): boolean {
  const value = process.env[name];
  if (!value) return defaultValue;
  return value.toLowerCase() === 'true';
}

// Use a getter-based config to ensure values are read after dotenv loads
export const config: EnvConfig = {
  get nodeEnv() { return optionalEnv('NODE_ENV', 'development'); },
  get port() { return numberEnv('PORT', 8080); },
  get frontendUrl() { return optionalEnv('FRONTEND_URL', 'http://localhost:3000'); },
  get firebaseProjectId() { return optionalEnv('FIREBASE_PROJECT_ID', 'inicet-prep-dev'); },
  get firebaseServiceAccount() { return optionalEnv('FIREBASE_SERVICE_ACCOUNT'); },
  get openaiApiKey() { return optionalEnv('OPENAI_API_KEY'); },
  get anthropicApiKey() { return optionalEnv('ANTHROPIC_API_KEY'); },
  get geminiApiKey() { return optionalEnv('GEMINI_API_KEY'); },
  get defaultLlmProvider() { return optionalEnv('DEFAULT_LLM_PROVIDER', 'anthropic') as 'openai' | 'anthropic' | 'gemini'; },
  get rateLimitWindowMs() { return numberEnv('RATE_LIMIT_WINDOW_MS', 60000); },
  get rateLimitMaxRequests() { return numberEnv('RATE_LIMIT_MAX_REQUESTS', 100); },
  get llmRateLimitPerMinute() { return numberEnv('LLM_RATE_LIMIT_PER_MINUTE', 20); },
  get enableAuditLogs() { return booleanEnv('ENABLE_AUDIT_LOGS', true); },
};

// Validate LLM providers
export function validateLLMConfig(): void {
  const { openaiApiKey, anthropicApiKey, geminiApiKey, defaultLlmProvider } = config;

  const providerKeyMap = {
    openai: openaiApiKey,
    anthropic: anthropicApiKey,
    gemini: geminiApiKey,
  };

  if (!providerKeyMap[defaultLlmProvider]) {
    console.warn(`⚠️ Warning: Default LLM provider '${defaultLlmProvider}' has no API key configured`);
  }

  const configuredProviders = Object.entries(providerKeyMap)
    .filter(([_, key]) => !!key)
    .map(([provider]) => provider);

  if (configuredProviders.length === 0) {
    console.warn('⚠️ Warning: No LLM API keys configured. Chat features will not work.');
  } else {
    console.log(`✅ LLM Providers configured: ${configuredProviders.join(', ')}`);
  }
}

export default config;
