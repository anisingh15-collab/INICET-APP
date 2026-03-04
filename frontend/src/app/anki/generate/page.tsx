'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { ankiConnect } from '@/lib/ankiConnect';
import {
  ArrowLeft,
  Sparkles,
  CheckCircle,
  XCircle,
  Trash2,
  Send,
  Image as ImageIcon,
  FileText,
  Upload,
  RefreshCw,
  MessageSquare,
  Check,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import type { AnkiSourceType } from '@inicet/shared/types';

interface GeneratedCard {
  id: string;
  front: string;
  back: string;
  extra: string;
  tags: string;
  selected: boolean;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type Step = 'input' | 'review' | 'refine' | 'final';

const SOURCE_TYPES = [
  { id: 'gemini', value: 'notes', label: 'Gemini Study Notes', desc: 'From Gemini study module' },
  { id: 'marrow', value: 'notes', label: 'Marrow QBank', desc: 'From question explanations' },
  { id: 'mistake-list', value: 'mistake-list', label: 'Mistake List', desc: 'From wrong/guessed Qs' },
  { id: 'manual', value: 'manual', label: 'Custom Text', desc: 'Any study content' },
] as const satisfies Array<{ id: string; value: AnkiSourceType; label: string; desc: string }>;

export default function AnkiGeneratePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTopicId = searchParams.get('topicId');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Form state
  const [topics, setTopics] = useState<Array<{ id: string; name: string; subject: string; system: string }>>([]);
  const [topicId, setTopicId] = useState(preselectedTopicId || '');
  const [sourceTypeId, setSourceTypeId] = useState('gemini');
  const [sourceText, setSourceText] = useState('');
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [extractedText, setExtractedText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);

  // Generation state
  const [step, setStep] = useState<Step>('input');
  const [isGenerating, setIsGenerating] = useState(false);
  const [cards, setCards] = useState<GeneratedCard[]>([]);
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());

  // Refinement chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);

  // Anki state
  const [ankiConnected, setAnkiConnected] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [selectedDeck, setSelectedDeck] = useState('');
  const [ankiDecks, setAnkiDecks] = useState<string[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadTopics();
      checkAnkiConnection();
    }
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  async function loadTopics() {
    const res = await apiClient.getTopics();
    if (res.success && res.data) {
      setTopics(res.data.topics.map((t: any) => ({
        id: t.id,
        name: t.name,
        subject: t.subject || 'General',
        system: t.system || 'General',
      })));
    }
  }

  async function checkAnkiConnection() {
    try {
      const connected = await ankiConnect.ping();
      setAnkiConnected(connected);
      if (connected) {
        const decks = await ankiConnect.getDeckNames();
        setAnkiDecks(decks);
        const inicetDeck = decks.find(d => d.startsWith('INI-CET'));
        if (inicetDeck) setSelectedDeck(inicetDeck);
      }
    } catch {
      setAnkiConnected(false);
    }
  }

  // Handle image upload
  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    setUploadedImages(prev => [...prev, ...files]);
  }

  function removeImage(index: number) {
    setUploadedImages(prev => prev.filter((_, i) => i !== index));
  }

  // Extract text from images using OCR (via backend)
  async function extractTextFromImages() {
    if (uploadedImages.length === 0) return;

    setIsExtracting(true);
    try {
      // For now, we'll show a placeholder - in production, this would call an OCR API
      // You can integrate Google Vision API, Tesseract.js, or Claude's vision capabilities
      toast.error('Image OCR not yet implemented - please paste text directly for now');

      // TODO: Implement actual OCR
      // const formData = new FormData();
      // uploadedImages.forEach(img => formData.append('images', img));
      // const res = await fetch('/api/ocr/extract', { method: 'POST', body: formData });
      // const data = await res.json();
      // setExtractedText(data.text);
    } catch (error) {
      toast.error('Failed to extract text from images');
    } finally {
      setIsExtracting(false);
    }
  }

  // Generate cards
  async function handleGenerate() {
    const content = sourceText || extractedText;
    if (!topicId || !content.trim()) {
      toast.error('Please select a topic and enter content');
      return;
    }

    setIsGenerating(true);
    setCards([]);

    // Get the actual sourceType value from the selected ID
    const selectedSource = SOURCE_TYPES.find(s => s.id === sourceTypeId);
    const sourceType: AnkiSourceType = selectedSource?.value || 'notes';

    try {
      const res = await apiClient.generateAnki({
        topicId,
        sourceText: content,
        sourceType,
      });

      if (res.success && res.data) {
        const generatedCards: GeneratedCard[] = (res.data.preview || []).map((card: any, idx: number) => ({
          id: `card-${idx}-${Date.now()}`,
          front: card.front,
          back: card.back || '',
          extra: card.extra || '',
          tags: card.tags || '',
          selected: true,
        }));

        setCards(generatedCards);
        setStep('review');
        setChatMessages([{
          role: 'assistant',
          content: `Generated ${generatedCards.length} cards. Review them below - you can delete any cards you don't want, or chat with me to refine the deck.`,
        }]);

        toast.success(`Generated ${generatedCards.length} cards!`);
      } else {
        toast.error(res.error || 'Failed to generate cards');
      }
    } catch (error) {
      toast.error('Failed to generate cards');
    } finally {
      setIsGenerating(false);
    }
  }

  // Toggle card selection
  function toggleCardSelection(cardId: string) {
    setCards(prev => prev.map(card =>
      card.id === cardId ? { ...card, selected: !card.selected } : card
    ));
  }

  // Delete card
  function deleteCard(cardId: string) {
    setCards(prev => prev.filter(card => card.id !== cardId));
    toast.success('Card removed');
  }

  // Toggle card expansion
  function toggleCardExpansion(cardId: string) {
    setExpandedCards(prev => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  }

  // Select/deselect all
  function selectAll() {
    setCards(prev => prev.map(card => ({ ...card, selected: true })));
  }

  function deselectAll() {
    setCards(prev => prev.map(card => ({ ...card, selected: false })));
  }

  // Chat refinement
  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || isRefining) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsRefining(true);

    try {
      // Build context with current cards
      const currentCardsCSV = cards
        .filter(c => c.selected)
        .map(c => `${c.front}|${c.back}|${c.extra}|${c.tags}`)
        .join('\n');

      const topic = topics.find(t => t.id === topicId);

      // Call the dedicated refine endpoint
      const res = await apiClient.refineAnki({
        currentCards: currentCardsCSV,
        userRequest: userMessage,
        topic: topic?.name || '',
        subject: topic?.subject || '',
        system: topic?.system || '',
      });

      if (res.success && res.data) {
        const assistantMessage = res.data.response;

        // Try to parse new cards from the response - support multiple formats
        // Format 1: ```csv ... ```
        // Format 2: ``` ... ```
        // Format 3: Raw CSV lines (lines containing | delimiter)
        let csvContent = '';

        const csvMatch = assistantMessage.match(/```(?:csv)?\n?([\s\S]*?)```/);
        if (csvMatch) {
          csvContent = csvMatch[1].trim();
        } else {
          // Try to extract raw CSV lines (lines with pipe delimiters that look like cards)
          const lines = assistantMessage.split('\n');
          const csvLines = lines.filter(line => {
            const parts = line.split('|');
            return parts.length >= 2 && (line.includes('{{c1::') || parts[0].length > 10);
          });
          if (csvLines.length > 0) {
            csvContent = csvLines.join('\n');
          }
        }

        if (csvContent) {
          const newCards = parseCSVToCards(csvContent);
          if (newCards.length > 0) {
            setCards(newCards);
            // Show a shorter message in chat since cards are updated visually
            setChatMessages(prev => [...prev, {
              role: 'assistant',
              content: `✅ Updated deck to ${newCards.length} cards. Check the card list on the left.`
            }]);
            toast.success(`Deck updated: ${newCards.length} cards`);
          } else {
            setChatMessages(prev => [...prev, { role: 'assistant', content: assistantMessage }]);
          }
        } else {
          // No CSV found, just show the message (might be a clarification question)
          setChatMessages(prev => [...prev, { role: 'assistant', content: assistantMessage }]);
        }
      } else {
        setChatMessages(prev => [...prev, {
          role: 'assistant',
          content: res.error || 'Sorry, I had trouble processing that. Try rephrasing your request.',
        }]);
      }
    } catch (error) {
      console.error('Refine error:', error);
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Sorry, I had trouble processing that. Try rephrasing your request.',
      }]);
    } finally {
      setIsRefining(false);
    }
  }

  function parseCSVToCards(csv: string): GeneratedCard[] {
    const lines = csv.trim().split('\n').filter(line => line.trim());
    const timestamp = Date.now();

    return lines
      .map((line, idx) => {
        // Skip header lines or empty lines
        if (line.toLowerCase().startsWith('front|') || !line.includes('|')) {
          return null;
        }

        const parts = line.split('|');
        const front = parts[0]?.trim() || '';
        const back = parts[1]?.trim() || '';
        const extra = parts[2]?.trim() || '';
        const tags = parts[3]?.trim() || '';

        // Skip if no meaningful front content
        if (!front || front.length < 5) {
          return null;
        }

        return {
          id: `card-${idx}-${timestamp}`,
          front,
          back,
          extra,
          tags,
          selected: true,
        };
      })
      .filter((card): card is GeneratedCard => card !== null);
  }

  // Push to Anki
  async function handlePushToAnki() {
    const selectedCards = cards.filter(c => c.selected);
    if (selectedCards.length === 0) {
      toast.error('No cards selected');
      return;
    }

    if (!selectedDeck) {
      toast.error('Please select a deck');
      return;
    }

    setIsPushing(true);
    try {
      const csvContent = selectedCards
        .map(c => `${c.front}|${c.back}|${c.extra}|${c.tags}`)
        .join('\n');

      const topic = topics.find(t => t.id === topicId);
      const result = await ankiConnect.pushCardsFromCSV(
        csvContent,
        selectedDeck,
        `INI-CET: ${topic?.name || 'Study Cards'}`
      );

      toast.success(`Pushed ${result.success} cards to Anki! (${result.duplicates} duplicates skipped)`);
      setStep('final');
    } catch (error) {
      toast.error('Failed to push cards to Anki');
    } finally {
      setIsPushing(false);
    }
  }

  // Download CSV
  function downloadCSV() {
    const selectedCards = cards.filter(c => c.selected);
    if (selectedCards.length === 0) {
      toast.error('No cards selected');
      return;
    }

    try {
      const csv = selectedCards
        .map(c => `${c.front}|${c.back}|${c.extra}|${c.tags}`)
        .join('\n');

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      // Create and configure link
      const link = document.createElement('a');
      link.href = url;
      link.download = `anki_cards_${new Date().toISOString().split('T')[0]}.csv`;
      link.style.visibility = 'hidden';
      link.style.position = 'absolute';
      link.style.left = '-9999px';

      // Append, click, then clean up after a delay
      document.body.appendChild(link);
      link.click();

      // Clean up after download starts
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 100);

      toast.success('Downloaded CSV');
    } catch (error) {
      console.error('Download failed:', error);
      toast.error('Failed to download CSV');
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  const selectedCount = cards.filter(c => c.selected).length;

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Link
              href="/anki"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Anki
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">Generate Anki Cards</h1>
            <p className="text-surface-500 mt-1">
              Create, refine, and export high-yield flashcards
            </p>
          </div>

          {/* Step Indicator */}
          <div className="flex items-center gap-2 mb-6">
            {['Input', 'Review & Refine', 'Export'].map((label, idx) => {
              const stepNum = idx + 1;
              const isActive = (step === 'input' && stepNum === 1) ||
                              ((step === 'review' || step === 'refine') && stepNum === 2) ||
                              (step === 'final' && stepNum === 3);
              const isPast = (stepNum === 1 && step !== 'input') ||
                            (stepNum === 2 && step === 'final');

              return (
                <div key={label} className="flex items-center">
                  <div className={clsx(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
                    isActive ? 'bg-primary-500 text-white' :
                    isPast ? 'bg-accent-500 text-white' :
                    'bg-surface-200 text-surface-500'
                  )}>
                    {isPast ? <Check size={16} /> : stepNum}
                  </div>
                  <span className={clsx(
                    'ml-2 text-sm',
                    isActive ? 'text-surface-900 font-medium' : 'text-surface-500'
                  )}>
                    {label}
                  </span>
                  {idx < 2 && <div className="w-12 h-px bg-surface-200 mx-4" />}
                </div>
              );
            })}
          </div>

          {/* Step 1: Input */}
          {step === 'input' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="card p-6 space-y-4">
                {/* Topic Selection */}
                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Topic <span className="text-danger-500">*</span>
                  </label>
                  <select
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                    className="input-field w-full"
                  >
                    <option value="">Select topic...</option>
                    {topics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.name} ({topic.subject})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Source Type */}
                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Content Source
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {SOURCE_TYPES.map((type) => (
                      <label
                        key={type.id}
                        className={clsx(
                          'flex flex-col p-3 rounded-lg border cursor-pointer transition-colors',
                          sourceTypeId === type.id
                            ? 'border-primary-500 bg-primary-50'
                            : 'border-surface-200 hover:bg-surface-50'
                        )}
                      >
                        <input
                          type="radio"
                          name="sourceType"
                          value={type.id}
                          checked={sourceTypeId === type.id}
                          onChange={(e) => setSourceTypeId(e.target.value)}
                          className="sr-only"
                        />
                        <span className="font-medium text-sm">{type.label}</span>
                        <span className="text-xs text-surface-500">{type.desc}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Content Input */}
                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Paste Content <span className="text-danger-500">*</span>
                  </label>
                  <textarea
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    className="input-field w-full h-64 font-mono text-sm resize-none"
                    placeholder={
                      sourceTypeId === 'mistake-list'
                        ? 'List your wrong/guessed questions:\n\n1. Li-Fraumeni syndrome - confused p53 with other genes\n2. BCL-2 mechanism - forgot it prevents apoptosis'
                        : sourceTypeId === 'gemini'
                        ? 'Paste your Gemini study module content here...'
                        : sourceTypeId === 'marrow'
                        ? 'Paste the Marrow question explanation here...'
                        : 'Paste any study content here...'
                    }
                  />
                </div>

                {/* Image Upload (Future) */}
                <div className="border-2 border-dashed border-surface-200 rounded-lg p-4">
                  <div className="text-center">
                    <ImageIcon className="mx-auto text-surface-400 mb-2" size={24} />
                    <p className="text-sm text-surface-500">
                      Screenshot upload coming soon
                    </p>
                    <p className="text-xs text-surface-400 mt-1">
                      For now, please paste text directly
                    </p>
                  </div>
                </div>

                {/* Generate Button */}
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating || !topicId || !sourceText.trim()}
                  className="btn-primary w-full py-3 flex items-center justify-center gap-2"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw size={18} className="animate-spin" />
                      Generating Cards...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Generate Cards
                    </>
                  )}
                </button>
              </div>

              {/* Tips Panel */}
              <div className="card p-6">
                <h3 className="font-semibold text-surface-900 mb-4">Tips for Best Results</h3>
                <div className="space-y-4 text-sm text-surface-600">
                  <div>
                    <h4 className="font-medium text-surface-800">For Gemini Notes:</h4>
                    <p>Copy the entire topic content including tables and lists.</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-surface-800">For Marrow Explanations:</h4>
                    <p>Include the question stem and full explanation. Focus on questions you got wrong.</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-surface-800">For Mistake Lists:</h4>
                    <p>Describe what confused you and why you got it wrong. This helps generate targeted cards.</p>
                  </div>
                  <div className="bg-primary-50 rounded-lg p-3 mt-4">
                    <h4 className="font-medium text-primary-800">Pro Tip</h4>
                    <p className="text-primary-700 text-xs mt-1">
                      After generation, you can chat to refine cards - ask to add mnemonics,
                      create more discriminator cards, or remove redundant content.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Review & Refine */}
          {(step === 'review' || step === 'refine') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cards List */}
              <div className="lg:col-span-2 space-y-4">
                {/* Selection Controls */}
                <div className="card p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-surface-600">
                      {selectedCount} of {cards.length} cards selected
                    </span>
                    <button
                      onClick={selectAll}
                      className="text-sm text-primary-600 hover:text-primary-700"
                    >
                      Select All
                    </button>
                    <button
                      onClick={deselectAll}
                      className="text-sm text-surface-500 hover:text-surface-700"
                    >
                      Deselect All
                    </button>
                  </div>
                  <button
                    onClick={() => setStep('input')}
                    className="text-sm text-surface-500 hover:text-surface-700"
                  >
                    ← Back to Input
                  </button>
                </div>

                {/* Cards */}
                <div className="space-y-3">
                  {cards.map((card, idx) => (
                    <div
                      key={card.id}
                      className={clsx(
                        'card overflow-hidden transition-all',
                        !card.selected && 'opacity-50'
                      )}
                    >
                      <div
                        className="p-4 cursor-pointer flex items-start gap-3"
                        onClick={() => toggleCardExpansion(card.id)}
                      >
                        {/* Selection checkbox */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCardSelection(card.id);
                          }}
                          className={clsx(
                            'w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center mt-0.5',
                            card.selected
                              ? 'bg-primary-500 border-primary-500 text-white'
                              : 'border-surface-300'
                          )}
                        >
                          {card.selected && <Check size={12} />}
                        </button>

                        {/* Card content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-surface-900 font-mono">
                              {card.front.length > 100
                                ? card.front.slice(0, 100) + '...'
                                : card.front}
                            </p>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteCard(card.id);
                                }}
                                className="p-1 text-surface-400 hover:text-danger-500"
                              >
                                <Trash2 size={16} />
                              </button>
                              {expandedCards.has(card.id) ? (
                                <ChevronUp size={16} className="text-surface-400" />
                              ) : (
                                <ChevronDown size={16} className="text-surface-400" />
                              )}
                            </div>
                          </div>

                          {/* Tags */}
                          <div className="flex flex-wrap gap-1 mt-2">
                            {card.tags.split(' ').filter(Boolean).slice(0, 4).map((tag, tidx) => (
                              <span key={tidx} className="text-xs px-1.5 py-0.5 bg-surface-100 text-surface-600 rounded">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Expanded content */}
                      {expandedCards.has(card.id) && (
                        <div className="px-4 pb-4 pt-0 ml-8 space-y-3 border-t border-surface-100 mt-2 pt-3">
                          <div>
                            <span className="text-xs font-medium text-surface-500 uppercase">Front</span>
                            <p className="text-sm text-surface-800 font-mono bg-surface-50 p-2 rounded mt-1">
                              {card.front}
                            </p>
                          </div>
                          {card.back && (
                            <div>
                              <span className="text-xs font-medium text-surface-500 uppercase">Back</span>
                              <p className="text-sm text-surface-800 font-mono bg-surface-50 p-2 rounded mt-1">
                                {card.back}
                              </p>
                            </div>
                          )}
                          {card.extra && (
                            <div>
                              <span className="text-xs font-medium text-surface-500 uppercase">Extra</span>
                              <p className="text-sm text-surface-600 mt-1">{card.extra}</p>
                            </div>
                          )}
                          <div>
                            <span className="text-xs font-medium text-surface-500 uppercase">All Tags</span>
                            <p className="text-sm text-surface-600 mt-1">{card.tags}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Chat & Export Panel */}
              <div className="space-y-4">
                {/* Refinement Chat */}
                <div className="card flex flex-col h-[400px]">
                  <div className="p-3 border-b border-surface-200 flex items-center gap-2">
                    <MessageSquare size={16} className="text-primary-500" />
                    <span className="font-medium text-sm">Refine Cards</span>
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={clsx(
                          'text-sm p-2 rounded-lg',
                          msg.role === 'user'
                            ? 'bg-primary-100 text-primary-900 ml-4'
                            : 'bg-surface-100 text-surface-800 mr-4'
                        )}
                      >
                        {msg.content}
                      </div>
                    ))}
                    {isRefining && (
                      <div className="flex items-center gap-2 text-surface-500 text-sm">
                        <RefreshCw size={14} className="animate-spin" />
                        Thinking...
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Input */}
                  <form onSubmit={handleChatSubmit} className="p-3 border-t border-surface-200">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Add mnemonics, remove duplicates..."
                        className="input-field flex-1 text-sm"
                        disabled={isRefining}
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || isRefining}
                        className="btn-primary px-3"
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </form>
                </div>

                {/* Export Options */}
                <div className="card p-4 space-y-4">
                  <h3 className="font-medium text-surface-900">Export Cards</h3>

                  {ankiConnected ? (
                    <>
                      <div>
                        <label className="block text-sm text-surface-600 mb-1">
                          Select Deck
                        </label>
                        <select
                          value={selectedDeck}
                          onChange={(e) => setSelectedDeck(e.target.value)}
                          className="input-field w-full text-sm"
                        >
                          <option value="">Choose deck...</option>
                          {ankiDecks.map(deck => (
                            <option key={deck} value={deck}>{deck}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Or create new: INI-CET::TopicName"
                          className="input-field w-full text-sm mt-2"
                          onBlur={(e) => {
                            if (e.target.value) setSelectedDeck(e.target.value);
                          }}
                        />
                      </div>

                      <button
                        onClick={handlePushToAnki}
                        disabled={isPushing || selectedCount === 0 || !selectedDeck}
                        className="btn-primary w-full py-2.5 flex items-center justify-center gap-2"
                      >
                        {isPushing ? (
                          <>
                            <RefreshCw size={16} className="animate-spin" />
                            Pushing...
                          </>
                        ) : (
                          <>
                            <Upload size={16} />
                            Push {selectedCount} Cards to Anki
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <div className="text-center py-4">
                      <p className="text-sm text-surface-500 mb-2">
                        Anki not connected
                      </p>
                      <button
                        onClick={checkAnkiConnection}
                        className="text-sm text-primary-600 hover:text-primary-700"
                      >
                        Check Connection
                      </button>
                    </div>
                  )}

                  <div className="border-t border-surface-200 pt-4">
                    <button
                      onClick={downloadCSV}
                      disabled={selectedCount === 0}
                      className="btn-secondary w-full py-2"
                    >
                      Download CSV ({selectedCount} cards)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Success */}
          {step === 'final' && (
            <div className="card p-8 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-full bg-accent-100 flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="text-accent-600" size={32} />
              </div>
              <h2 className="text-xl font-semibold text-surface-900 mb-2">
                Cards Pushed to Anki!
              </h2>
              <p className="text-surface-600 mb-6">
                Your cards are now in your Anki deck and ready for review.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => {
                    setStep('input');
                    setCards([]);
                    setSourceText('');
                    setChatMessages([]);
                  }}
                  className="btn-primary"
                >
                  Generate More Cards
                </button>
                <Link href="/anki" className="btn-secondary">
                  Back to Anki
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
