/**
 * AnkiConnect API Routes
 *
 * These routes act as a proxy between the frontend and the user's local
 * AnkiConnect instance. This allows the web app to communicate with Anki
 * running on the user's machine.
 *
 * Note: AnkiConnect must be configured to allow requests from localhost:3000
 */

import { Router } from 'express';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { AnkiConnectService } from '../services/ankiConnect';

const router = Router();

// Create AnkiConnect instance
// In production, this would use the user's configured URL
const getAnkiConnect = (url?: string) => new AnkiConnectService(url);

// GET /api/anki-connect/status - Check AnkiConnect availability
router.get('/status', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const anki = getAnkiConnect(ankiUrl);

  try {
    const isConnected = await anki.ping();

    if (isConnected) {
      const version = await anki.getVersion();
      const decks = await anki.getDeckNames();
      const models = await anki.getModelNames();

      res.json({
        success: true,
        data: {
          connected: true,
          version,
          deckCount: decks.length,
          decks: decks.slice(0, 20), // Limit to first 20
          modelCount: models.length,
        },
      });
    } else {
      res.json({
        success: true,
        data: {
          connected: false,
          error: 'AnkiConnect not responding',
        },
      });
    }
  } catch (error) {
    res.json({
      success: true,
      data: {
        connected: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
}));

// GET /api/anki-connect/decks - List all decks
router.get('/decks', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const anki = getAnkiConnect(ankiUrl);

  const decks = await anki.getDeckNamesAndIds();

  // Get stats for each deck
  const deckNames = Object.keys(decks);
  const statsRaw = await anki.getDeckStats(deckNames);

  // Transform stats into the expected format
  const deckStats: Record<string, { new: number; learning: number; due: number; total: number }> = {};
  for (const name of deckNames) {
    const deckId = decks[name];
    const rawStat = statsRaw[deckId];
    deckStats[name] = {
      new: rawStat?.new_count || 0,
      learning: rawStat?.learn_count || 0,
      due: rawStat?.review_count || 0,
      total: rawStat?.total_in_deck || 0,
    };
  }

  res.json({
    success: true,
    data: {
      decks: deckNames,
      deckStats,
    },
  });
}));

// POST /api/anki-connect/decks - Create a new deck
router.post('/decks', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const { deckName } = req.body;

  if (!deckName || typeof deckName !== 'string') {
    throw BadRequestError('deckName is required');
  }

  const anki = getAnkiConnect(ankiUrl);
  const deckId = await anki.createDeck(deckName);

  res.json({
    success: true,
    data: { deckId, deckName },
  });
}));

// POST /api/anki-connect/push - Push cards to Anki
router.post('/push', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const ankiUrl = req.query.url as string | undefined;
  const { exportId, deckName } = req.body;

  if (!exportId || typeof exportId !== 'string') {
    throw BadRequestError('exportId is required');
  }

  if (!deckName || typeof deckName !== 'string') {
    throw BadRequestError('deckName is required');
  }

  // Get the export from Firestore
  const exportRef = getUserSubcollection(userId, 'ankiExports').doc(exportId);
  const exportDoc = await exportRef.get();

  if (!exportDoc.exists) {
    throw BadRequestError('Export not found');
  }

  const exportData = exportDoc.data()!;

  if (!exportData.isValid) {
    throw BadRequestError('Cannot push invalid export to Anki');
  }

  const anki = getAnkiConnect(ankiUrl);

  // Push cards to Anki
  const result = await anki.pushCardsToAnki(
    exportData.csvContent,
    deckName,
    `INI-CET: ${exportData.topicName || 'Unknown Topic'}`
  );

  // Update export with push info
  await exportRef.update({
    lastPushedToAnki: Timestamp.now(),
    ankiDeckName: deckName,
    ankiPushResult: {
      success: result.success,
      failed: result.failed,
      duplicates: result.duplicates,
      timestamp: Timestamp.now(),
    },
  });

  res.json({
    success: true,
    data: {
      success: result.success,
      failed: result.failed,
      duplicates: result.duplicates,
      noteIds: result.noteIds,
      deckName,
    },
  });
}));

// POST /api/anki-connect/push-csv - Push raw CSV content to Anki
router.post('/push-csv', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const { csvContent, deckName, source } = req.body;

  if (!csvContent || typeof csvContent !== 'string') {
    throw BadRequestError('csvContent is required');
  }

  if (!deckName || typeof deckName !== 'string') {
    throw BadRequestError('deckName is required');
  }

  const anki = getAnkiConnect(ankiUrl);

  const result = await anki.pushCardsToAnki(
    csvContent,
    deckName,
    source || 'INI-CET Prep App'
  );

  res.json({
    success: true,
    data: {
      success: result.success,
      failed: result.failed,
      duplicates: result.duplicates,
      noteIds: result.noteIds,
      deckName,
    },
  });
}));

// GET /api/anki-connect/deck/:deckName/stats - Get deck statistics
router.get('/deck/:deckName/stats', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const { deckName } = req.params;

  const anki = getAnkiConnect(ankiUrl);
  const stats = await anki.getDeckReviewStats(decodeURIComponent(deckName));

  res.json({
    success: true,
    data: stats,
  });
}));

// POST /api/anki-connect/sync - Trigger AnkiWeb sync
router.post('/sync', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const anki = getAnkiConnect(ankiUrl);

  await anki.sync();

  res.json({
    success: true,
    message: 'Sync triggered successfully',
  });
}));

// POST /api/anki-connect/browse - Open Anki browser with query
router.post('/browse', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const { query } = req.body;

  if (!query || typeof query !== 'string') {
    throw BadRequestError('query is required');
  }

  const anki = getAnkiConnect(ankiUrl);
  const cardIds = await anki.guiBrowse(query);

  res.json({
    success: true,
    data: { cardCount: cardIds.length },
  });
}));

// POST /api/anki-connect/review - Start review for a deck
router.post('/review', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const { deckName } = req.body;

  if (!deckName || typeof deckName !== 'string') {
    throw BadRequestError('deckName is required');
  }

  const anki = getAnkiConnect(ankiUrl);
  const started = await anki.guiDeckReview(deckName);

  res.json({
    success: true,
    data: { started },
  });
}));

// GET /api/anki-connect/models - Get available note models
router.get('/models', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const anki = getAnkiConnect(ankiUrl);

  const models = await anki.getModelNames();

  // Get field names for each model
  const modelsWithFields = await Promise.all(
    models.slice(0, 20).map(async (name) => {
      const fields = await anki.getModelFieldNames(name);
      return { name, fields };
    })
  );

  res.json({
    success: true,
    data: { models: modelsWithFields },
  });
}));

// POST /api/anki-connect/ensure-models - Ensure our custom models exist
router.post('/ensure-models', asyncHandler(async (req, res) => {
  const ankiUrl = req.query.url as string | undefined;
  const anki = getAnkiConnect(ankiUrl);

  await anki.ensureModels();

  res.json({
    success: true,
    message: 'INI-CET models ensured',
  });
}));

export default router;
