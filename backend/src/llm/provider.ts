import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { config } from '../config/env';

// Provider interface
export interface LLMProvider {
  name: string;
  generateCompletion(params: CompletionParams): Promise<CompletionResult>;
}

export interface CompletionParams {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export interface CompletionResult {
  content: string;
  tokenCount: {
    input: number;
    output: number;
    total: number;
  };
  provider: string;
}

// Anthropic Provider
class AnthropicProvider implements LLMProvider {
  name = 'anthropic';
  private client: Anthropic;

  constructor() {
    if (!config.anthropicApiKey) {
      throw new Error('Anthropic API key not configured');
    }
    this.client = new Anthropic({
      apiKey: config.anthropicApiKey,
    });
  }

  async generateCompletion(params: CompletionParams): Promise<CompletionResult> {
    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: params.maxTokens || 4096,
      temperature: params.temperature ?? 0.3,
      system: params.systemPrompt,
      messages: [
        { role: 'user', content: params.userPrompt }
      ],
    });

    const content = response.content
      .filter(block => block.type === 'text')
      .map(block => (block as { type: 'text'; text: string }).text)
      .join('\n');

    return {
      content,
      tokenCount: {
        input: response.usage.input_tokens,
        output: response.usage.output_tokens,
        total: response.usage.input_tokens + response.usage.output_tokens,
      },
      provider: this.name,
    };
  }
}

// OpenAI Provider
class OpenAIProvider implements LLMProvider {
  name = 'openai';
  private client: OpenAI;

  constructor() {
    if (!config.openaiApiKey) {
      throw new Error('OpenAI API key not configured');
    }
    this.client = new OpenAI({
      apiKey: config.openaiApiKey,
    });
  }

  async generateCompletion(params: CompletionParams): Promise<CompletionResult> {
    const response = await this.client.chat.completions.create({
      model: 'gpt-4o',
      max_tokens: params.maxTokens || 4096,
      temperature: params.temperature ?? 0.3,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt }
      ],
    });

    const content = response.choices[0]?.message?.content || '';

    return {
      content,
      tokenCount: {
        input: response.usage?.prompt_tokens || 0,
        output: response.usage?.completion_tokens || 0,
        total: response.usage?.total_tokens || 0,
      },
      provider: this.name,
    };
  }
}

// Provider factory
const providers: Record<string, () => LLMProvider> = {
  anthropic: () => new AnthropicProvider(),
  openai: () => new OpenAIProvider(),
};

let cachedProviders: Record<string, LLMProvider> = {};

export function getProvider(name?: string): LLMProvider {
  const providerName = name || config.defaultLlmProvider;
  
  if (cachedProviders[providerName]) {
    return cachedProviders[providerName];
  }

  const factory = providers[providerName];
  if (!factory) {
    throw new Error(`Unknown LLM provider: ${providerName}`);
  }

  const provider = factory();
  cachedProviders[providerName] = provider;
  return provider;
}

export function getAvailableProviders(): string[] {
  const available: string[] = [];
  
  if (config.anthropicApiKey) available.push('anthropic');
  if (config.openaiApiKey) available.push('openai');
  if (config.geminiApiKey) available.push('gemini');
  
  return available;
}

export default {
  getProvider,
  getAvailableProviders,
};
