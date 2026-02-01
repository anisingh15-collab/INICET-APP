import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { createChatSessionSchema, sendMessageSchema } from '../validators/schemas';
import { getProvider, getAvailableProviders } from '../llm/provider';
import { llmRateLimiter } from '../middleware/rateLimit';

const router = Router();

const CHAT_SYSTEM_PROMPT = `You are an AI assistant specialized in medical education for INI-CET/NEET-PG/USMLE exam preparation. You help with:

1. Analyzing mistakes and knowledge gaps
2. Explaining complex medical concepts
3. Creating mnemonics and memory aids
4. Clarifying confusing topics
5. Generating study materials

You are talking to a first-year Orthopedics resident who prefers:
- Conceptual understanding over rote memorization
- High-yield, exam-relevant information
- Clear discriminating features between similar conditions
- Practical clinical correlations

Keep responses focused and exam-oriented. Use clinical mnemonics where helpful.`;

// GET /api/chat/providers - Get available LLM providers
router.get('/providers', asyncHandler(async (req, res) => {
  const providers = getAvailableProviders();
  res.json({ success: true, data: providers });
}));

// GET /api/chat/sessions - List chat sessions
router.get('/sessions', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  
  const sessionsRef = getUserSubcollection(userId, 'chatSessions');
  const snapshot = await sessionsRef
    .orderBy('updatedAt', 'desc')
    .limit(50)
    .get();
  
  const sessions = snapshot.docs.map(doc => ({
    id: doc.id,
    title: doc.data().title,
    linkedTopicId: doc.data().linkedTopicId,
    messageCount: doc.data().messages?.length || 0,
    createdAt: doc.data().createdAt,
    updatedAt: doc.data().updatedAt,
  }));

  res.json({ success: true, data: sessions });
}));

// GET /api/chat/sessions/:id - Get single chat session
router.get('/sessions/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const sessionRef = getUserSubcollection(userId, 'chatSessions').doc(id);
  const doc = await sessionRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Chat session not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/chat/sessions - Create new chat session
router.post('/sessions', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = createChatSessionSchema.parse(req.body);
  
  const sessionsRef = getUserSubcollection(userId, 'chatSessions');
  const now = Timestamp.now();
  
  const sessionData = {
    title: input.title || 'New Conversation',
    messages: [],
    linkedTopicId: input.linkedTopicId || null,
    llmProvider: 'anthropic',
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await sessionsRef.add(sessionData);
  
  res.status(201).json({
    success: true,
    data: { id: docRef.id, ...sessionData },
  });
}));

// POST /api/chat/sessions/:id/message - Send message
router.post('/sessions/:id/message', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const input = sendMessageSchema.parse(req.body);
  
  const sessionRef = getUserSubcollection(userId, 'chatSessions').doc(id);
  const sessionDoc = await sessionRef.get();
  
  if (!sessionDoc.exists) {
    throw NotFoundError('Chat session not found');
  }

  const sessionData = sessionDoc.data()!;
  const now = Timestamp.now();

  // Add user message
  const userMessage = {
    role: 'user' as const,
    content: input.content,
    timestamp: now,
    action: input.action,
  };

  // Build context for LLM
  let contextInfo = '';
  if (input.context?.topicId) {
    const topicRef = getUserSubcollection(userId, 'topics').doc(input.context.topicId);
    const topicDoc = await topicRef.get();
    if (topicDoc.exists) {
      const topic = topicDoc.data()!;
      contextInfo += `\nCurrent topic: ${topic.name} (${topic.subject} - ${topic.system})`;
    }
  }
  if (input.context?.wrongList?.length) {
    contextInfo += `\nMistakes to address:\n${input.context.wrongList.join('\n')}`;
  }

  // Build message history for context
  const recentMessages = (sessionData.messages || [])
    .slice(-10)
    .map((m: any) => ({
      role: m.role,
      content: m.content,
    }));

  // Handle specific actions
  let output = null;
  let assistantContent = '';

  if (input.action) {
    // For actions, use specialized prompts
    const actionPrompt = buildActionPrompt(input.action, input.content, contextInfo);
    
    const provider = getProvider();
    const completion = await provider.generateCompletion({
      systemPrompt: getActionSystemPrompt(input.action),
      userPrompt: actionPrompt,
      maxTokens: 4096,
      temperature: 0.3,
    });

    assistantContent = completion.content;

    // For generate actions, we might create artifacts
    if (input.action === 'generate-mnemonic') {
      // Save mnemonic
      const mnemonicsRef = getUserSubcollection(userId, 'mnemonics');
      const mnemonicDoc = await mnemonicsRef.add({
        topicId: input.context?.topicId || null,
        tags: [],
        content: assistantContent,
        explanation: '',
        targetConcept: input.content.slice(0, 100),
        createdAt: now,
        source: 'generated',
      });

      output = {
        type: 'mnemonic',
        id: mnemonicDoc.id,
        preview: assistantContent.slice(0, 200),
      };
    }
  } else {
    // Regular conversation
    const fullPrompt = contextInfo 
      ? `${input.content}\n\nContext: ${contextInfo}`
      : input.content;

    const provider = getProvider();
    const completion = await provider.generateCompletion({
      systemPrompt: CHAT_SYSTEM_PROMPT,
      userPrompt: fullPrompt,
      maxTokens: 2048,
      temperature: 0.5,
    });

    assistantContent = completion.content;
  }

  // Add assistant message
  const assistantMessage = {
    role: 'assistant' as const,
    content: assistantContent,
    timestamp: Timestamp.now(),
    ...(output ? { outputId: output.id } : {}),
  };

  // Update session
  const updatedMessages = [
    ...(sessionData.messages || []),
    userMessage,
    assistantMessage,
  ];

  // Auto-generate title from first message if needed
  let title = sessionData.title;
  if (title === 'New Conversation' && updatedMessages.length === 2) {
    title = input.content.slice(0, 50) + (input.content.length > 50 ? '...' : '');
  }

  await sessionRef.update({
    messages: updatedMessages,
    title,
    updatedAt: Timestamp.now(),
  });

  res.json({
    success: true,
    data: {
      message: assistantMessage,
      output,
    },
  });
}));

// DELETE /api/chat/sessions/:id - Delete chat session
router.delete('/sessions/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const sessionRef = getUserSubcollection(userId, 'chatSessions').doc(id);
  const doc = await sessionRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Chat session not found');
  }

  await sessionRef.delete();
  
  res.json({ success: true, message: 'Chat session deleted' });
}));

// Helper functions
function buildActionPrompt(action: string, content: string, context: string): string {
  switch (action) {
    case 'generate-mnemonic':
      return `Create a memorable mnemonic for:\n${content}\n${context}\n\nMake it catchy, medically accurate, and easy to remember. Include explanation of each letter/word.`;
    case 'generate-anki':
      return `Based on this content, suggest what Anki cards should be created:\n${content}\n${context}\n\nList the key concepts that need cards.`;
    case 'generate-micro-crn':
      return `Analyze this content and provide high-yield points for a Micro-CRN:\n${content}\n${context}`;
    case 'generate-e1p':
      return `Suggest key points for an Emergency One-Pager based on:\n${content}\n${context}`;
    default:
      return content;
  }
}

function getActionSystemPrompt(action: string): string {
  switch (action) {
    case 'generate-mnemonic':
      return `You are a medical education expert who creates memorable mnemonics. Create mnemonics that are:
- Easy to remember
- Clinically relevant
- Not offensive or inappropriate
- Include explanation for each component`;
    default:
      return CHAT_SYSTEM_PROMPT;
  }
}

export default router;
