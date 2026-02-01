'use client';

import { useState, useEffect } from 'react';
import { ankiConnect } from '@/lib/ankiConnect';
import apiClient from '@/lib/api';
import { X, Upload, Check, AlertCircle, Loader2, FolderPlus } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';

interface PushToAnkiModalProps {
  isOpen: boolean;
  onClose: () => void;
  exportId: string;
  topicName: string;
  cardCount: number;
  onSuccess?: () => void;
}

interface DeckInfo {
  name: string;
  stats: {
    new: number;
    learning: number;
    due: number;
    total: number;
  };
}

type Step = 'select-deck' | 'pushing' | 'success' | 'error';

export default function PushToAnkiModal({
  isOpen,
  onClose,
  exportId,
  topicName,
  cardCount,
  onSuccess,
}: PushToAnkiModalProps) {
  const [step, setStep] = useState<Step>('select-deck');
  const [decks, setDecks] = useState<DeckInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDeck, setSelectedDeck] = useState<string>('');
  const [newDeckName, setNewDeckName] = useState<string>('');
  const [showNewDeckInput, setShowNewDeckInput] = useState(false);
  const [result, setResult] = useState<{
    success: number;
    failed: number;
    duplicates: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadDecks();
      // Suggest a deck name based on topic
      setNewDeckName(`INI-CET::${topicName.replace(/[/:]/g, '-')}`);
    }
  }, [isOpen, topicName]);

  async function loadDecks() {
    setLoading(true);
    setError(null);
    try {
      const deckNames = await ankiConnect.getDeckNames();
      const statsRaw = await ankiConnect.getDeckStats(deckNames);

      const deckList: DeckInfo[] = deckNames.map(name => {
        // Find stats by deck name (stats are keyed by deck ID, but we need to look it up)
        const deckId = Object.keys(statsRaw).find(id => {
          const stat = statsRaw[parseInt(id)];
          return stat && deckNames.includes(name);
        });
        const stat = deckId ? statsRaw[parseInt(deckId)] : null;

        return {
          name,
          stats: {
            new: stat?.new_count || 0,
            learning: stat?.learn_count || 0,
            due: stat?.review_count || 0,
            total: stat?.total_in_deck || 0,
          },
        };
      });

      setDecks(deckList);

      // Pre-select the INI-CET deck if it exists
      const inicetDeck = deckList.find(d => d.name.startsWith('INI-CET'));
      if (inicetDeck) {
        setSelectedDeck(inicetDeck.name);
      }
    } catch (err) {
      setError('Failed to load decks. Is Anki running with AnkiConnect?');
    } finally {
      setLoading(false);
    }
  }

  async function handlePush() {
    const deckName = showNewDeckInput ? newDeckName : selectedDeck;

    if (!deckName) {
      toast.error('Please select or create a deck');
      return;
    }

    setStep('pushing');
    setError(null);

    try {
      // First, get the CSV content from the backend
      const exportRes = await apiClient.getAnkiExport(exportId);
      if (!exportRes.success || !exportRes.data) {
        throw new Error('Failed to fetch export data');
      }

      const csvContent = exportRes.data.csvContent;
      if (!csvContent) {
        throw new Error('Export has no CSV content');
      }

      // Push directly to Anki via client-side AnkiConnect
      const pushResult = await ankiConnect.pushCardsFromCSV(
        csvContent,
        deckName,
        `INI-CET: ${topicName}`
      );

      setResult({
        success: pushResult.success,
        failed: pushResult.failed,
        duplicates: pushResult.duplicates,
      });
      setStep('success');
      onSuccess?.();
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to push cards to Anki';
      setError(errorMessage);
      setStep('error');
    }
  }

  function handleClose() {
    setStep('select-deck');
    setResult(null);
    setError(null);
    setShowNewDeckInput(false);
    onClose();
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={handleClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-surface-200">
          <h2 className="text-lg font-semibold text-surface-900">
            Push to Anki
          </h2>
          <button
            onClick={handleClose}
            className="p-1 hover:bg-surface-100 rounded-lg transition-colors"
          >
            <X size={20} className="text-surface-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {step === 'select-deck' && (
            <>
              <div className="mb-4">
                <p className="text-surface-600">
                  Push <span className="font-medium">{cardCount} cards</span> from{' '}
                  <span className="font-medium">{topicName}</span> to Anki.
                </p>
              </div>

              {loading ? (
                <div className="py-8 text-center">
                  <Loader2 className="animate-spin mx-auto text-primary-500 mb-2" size={32} />
                  <p className="text-surface-500">Loading decks...</p>
                </div>
              ) : error ? (
                <div className="py-4 text-center">
                  <AlertCircle className="mx-auto text-danger-500 mb-2" size={32} />
                  <p className="text-danger-600">{error}</p>
                  <button
                    onClick={loadDecks}
                    className="btn-secondary btn-sm mt-4"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  {/* Deck Selection */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-surface-700 mb-2">
                      Select Deck
                    </label>

                    {!showNewDeckInput ? (
                      <>
                        <select
                          value={selectedDeck}
                          onChange={(e) => setSelectedDeck(e.target.value)}
                          className="input-field w-full"
                        >
                          <option value="">Choose a deck...</option>
                          {decks.map((deck) => (
                            <option key={deck.name} value={deck.name}>
                              {deck.name} ({deck.stats.total} cards)
                            </option>
                          ))}
                        </select>

                        <button
                          onClick={() => setShowNewDeckInput(true)}
                          className="mt-2 text-sm text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
                        >
                          <FolderPlus size={14} />
                          Create new deck
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          value={newDeckName}
                          onChange={(e) => setNewDeckName(e.target.value)}
                          placeholder="Deck name (use :: for sub-decks)"
                          className="input-field w-full"
                        />
                        <p className="text-xs text-surface-500 mt-1">
                          Use :: to create sub-decks, e.g., &quot;INI-CET::Anatomy::Head&quot;
                        </p>
                        <button
                          onClick={() => setShowNewDeckInput(false)}
                          className="mt-2 text-sm text-surface-600 hover:text-surface-700"
                        >
                          Choose existing deck instead
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {step === 'pushing' && (
            <div className="py-8 text-center">
              <Loader2 className="animate-spin mx-auto text-primary-500 mb-3" size={48} />
              <p className="text-surface-900 font-medium">Pushing cards to Anki...</p>
              <p className="text-surface-500 text-sm mt-1">This may take a moment</p>
            </div>
          )}

          {step === 'success' && result && (
            <div className="py-4 text-center">
              <div className="w-16 h-16 rounded-full bg-accent-100 flex items-center justify-center mx-auto mb-4">
                <Check className="text-accent-600" size={32} />
              </div>
              <p className="text-lg font-medium text-surface-900 mb-4">
                Cards pushed successfully!
              </p>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="bg-accent-50 rounded-lg p-3">
                  <p className="text-2xl font-bold text-accent-600">{result.success}</p>
                  <p className="text-xs text-surface-600">Added</p>
                </div>
                <div className="bg-warning-50 rounded-lg p-3">
                  <p className="text-2xl font-bold text-warning-600">{result.duplicates}</p>
                  <p className="text-xs text-surface-600">Duplicates</p>
                </div>
                <div className="bg-danger-50 rounded-lg p-3">
                  <p className="text-2xl font-bold text-danger-600">{result.failed}</p>
                  <p className="text-xs text-surface-600">Failed</p>
                </div>
              </div>
            </div>
          )}

          {step === 'error' && (
            <div className="py-4 text-center">
              <div className="w-16 h-16 rounded-full bg-danger-100 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="text-danger-600" size={32} />
              </div>
              <p className="text-lg font-medium text-surface-900 mb-2">
                Failed to push cards
              </p>
              <p className="text-danger-600 text-sm">{error}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-surface-200 bg-surface-50">
          {step === 'select-deck' && (
            <>
              <button
                onClick={handleClose}
                className="btn-secondary btn-md"
              >
                Cancel
              </button>
              <button
                onClick={handlePush}
                disabled={loading || (!selectedDeck && !newDeckName)}
                className="btn-primary btn-md inline-flex items-center gap-2"
              >
                <Upload size={18} />
                Push to Anki
              </button>
            </>
          )}

          {(step === 'success' || step === 'error') && (
            <button
              onClick={handleClose}
              className="btn-primary btn-md"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
