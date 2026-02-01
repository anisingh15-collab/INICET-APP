/**
 * AnkiConnect Client-Side Service
 *
 * Communicates directly with AnkiConnect running on the user's local machine.
 * AnkiConnect must be installed and running in Anki desktop.
 *
 * Plugin: https://ankiweb.net/shared/info/2055492159
 * API Docs: https://foosoft.net/projects/anki-connect/
 *
 * IMPORTANT: AnkiConnect must be configured to allow web requests.
 * In Anki, go to Tools > Add-ons > AnkiConnect > Config and set:
 * {
 *   "webCorsOriginList": ["http://localhost:3000", "http://127.0.0.1:3000"]
 * }
 */

const DEFAULT_ANKI_CONNECT_URL = 'http://127.0.0.1:8765';

interface AnkiConnectRequest {
  action: string;
  version: number;
  params?: Record<string, unknown>;
}

interface AnkiConnectResponse<T = unknown> {
  result: T;
  error: string | null;
}

export interface AnkiNote {
  deckName: string;
  modelName: string;
  fields: Record<string, string>;
  tags: string[];
  options?: {
    allowDuplicate?: boolean;
    duplicateScope?: string;
  };
}

class AnkiConnectClient {
  private baseUrl: string;
  private version: number = 6;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || DEFAULT_ANKI_CONNECT_URL;
  }

  /**
   * Make a request to AnkiConnect
   */
  private async request<T>(action: string, params?: Record<string, unknown>): Promise<T> {
    const payload: AnkiConnectRequest = {
      action,
      version: this.version,
      ...(params && { params }),
    };

    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`AnkiConnect HTTP error: ${response.status}`);
      }

      const data: AnkiConnectResponse<T> = await response.json();

      if (data.error) {
        throw new Error(`AnkiConnect error: ${data.error}`);
      }

      return data.result;
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
          throw new Error('Cannot connect to Anki. Make sure Anki is running with AnkiConnect installed.');
        }
        throw error;
      }
      throw new Error('Unknown AnkiConnect error');
    }
  }

  // ==================== Connection & Status ====================

  /**
   * Check if AnkiConnect is available
   */
  async ping(): Promise<boolean> {
    try {
      const version = await this.request<number>('version');
      return version >= 6;
    } catch {
      return false;
    }
  }

  /**
   * Get AnkiConnect version
   */
  async getVersion(): Promise<number> {
    return this.request<number>('version');
  }

  // ==================== Deck Operations ====================

  /**
   * Get all deck names
   */
  async getDeckNames(): Promise<string[]> {
    return this.request<string[]>('deckNames');
  }

  /**
   * Get deck names and IDs
   */
  async getDeckNamesAndIds(): Promise<Record<string, number>> {
    return this.request<Record<string, number>>('deckNamesAndIds');
  }

  /**
   * Create a new deck (handles nested decks with ::)
   */
  async createDeck(deckName: string): Promise<number> {
    return this.request<number>('createDeck', { deck: deckName });
  }

  /**
   * Get deck stats
   */
  async getDeckStats(deckNames: string[]): Promise<Record<string, {
    new_count: number;
    learn_count: number;
    review_count: number;
    total_in_deck: number;
  }>> {
    return this.request('getDeckStats', { decks: deckNames });
  }

  // ==================== Model (Note Type) Operations ====================

  /**
   * Get all model names
   */
  async getModelNames(): Promise<string[]> {
    return this.request<string[]>('modelNames');
  }

  /**
   * Create a new model (note type)
   */
  async createModel(params: {
    modelName: string;
    inOrderFields: string[];
    css?: string;
    isCloze?: boolean;
    cardTemplates: Array<{
      Name: string;
      Front: string;
      Back: string;
    }>;
  }): Promise<unknown> {
    return this.request('createModel', params);
  }

  // ==================== Note Operations ====================

  /**
   * Add a single note
   */
  async addNote(note: AnkiNote): Promise<number> {
    return this.request<number>('addNote', { note });
  }

  /**
   * Add multiple notes
   */
  async addNotes(notes: AnkiNote[]): Promise<(number | null)[]> {
    return this.request<(number | null)[]>('addNotes', { notes });
  }

  /**
   * Check if notes can be added (duplicate check)
   */
  async canAddNotes(notes: AnkiNote[]): Promise<boolean[]> {
    return this.request<boolean[]>('canAddNotes', { notes });
  }

  // ==================== GUI Operations ====================

  /**
   * Open deck browser to specific query
   */
  async guiBrowse(query: string): Promise<number[]> {
    return this.request<number[]>('guiBrowse', { query });
  }

  /**
   * Start review for a deck
   */
  async guiDeckReview(deckName: string): Promise<boolean> {
    return this.request<boolean>('guiDeckReview', { name: deckName });
  }

  /**
   * Sync with AnkiWeb
   */
  async sync(): Promise<void> {
    await this.request('sync');
  }

  // ==================== High-Level Operations ====================

  /**
   * Ensure our custom note types exist
   */
  async ensureModels(): Promise<void> {
    const models = await this.getModelNames();

    const css = `
      .card {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 18px;
        text-align: left;
        color: #1a1a1a;
        background-color: #ffffff;
        padding: 20px;
        line-height: 1.6;
      }
      .extra {
        margin-top: 20px;
        padding-top: 15px;
        border-top: 1px solid #e0e0e0;
        font-size: 14px;
        color: #666;
      }
      .source {
        margin-top: 15px;
        font-size: 12px;
        color: #999;
      }
      .cloze {
        font-weight: bold;
        color: #0066cc;
      }
    `;

    // Create INI-CET Basic model if it doesn't exist
    if (!models.includes('INI-CET Basic')) {
      await this.createModel({
        modelName: 'INI-CET Basic',
        inOrderFields: ['Front', 'Back', 'Extra', 'Source'],
        css,
        cardTemplates: [
          {
            Name: 'Card 1',
            Front: '{{Front}}',
            Back: '{{FrontSide}}<hr id="answer">{{Back}}<div class="extra">{{Extra}}</div><div class="source">{{Source}}</div>',
          },
        ],
      });
    }

    // Create INI-CET Cloze model if it doesn't exist
    if (!models.includes('INI-CET Cloze')) {
      await this.createModel({
        modelName: 'INI-CET Cloze',
        inOrderFields: ['Text', 'Extra', 'Source'],
        css,
        isCloze: true,
        cardTemplates: [
          {
            Name: 'Cloze',
            Front: '{{cloze:Text}}',
            Back: '{{cloze:Text}}<div class="extra">{{Extra}}</div><div class="source">{{Source}}</div>',
          },
        ],
      });
    }
  }

  /**
   * Parse CSV content and push cards to Anki
   */
  async pushCardsFromCSV(
    csvContent: string,
    deckName: string,
    source: string = 'INI-CET Prep App'
  ): Promise<{
    success: number;
    failed: number;
    duplicates: number;
    noteIds: number[];
  }> {
    // Ensure deck exists
    await this.createDeck(deckName);

    // Ensure our models exist
    await this.ensureModels();

    // Parse CSV content
    const lines = csvContent.trim().split('\n').filter(line => line.trim());
    const notes: AnkiNote[] = [];

    for (const line of lines) {
      const [front, back, extra, tagsStr] = line.split('|').map(s => s?.trim() || '');

      if (!front) continue;

      const tags = tagsStr ? tagsStr.split(' ').filter(t => t) : [];
      const isCloze = front.includes('{{c');

      if (isCloze) {
        notes.push({
          deckName,
          modelName: 'INI-CET Cloze',
          fields: {
            Text: front,
            Extra: extra || '',
            Source: source,
          },
          tags,
          options: {
            allowDuplicate: false,
            duplicateScope: 'deck',
          },
        });
      } else {
        notes.push({
          deckName,
          modelName: 'INI-CET Basic',
          fields: {
            Front: front,
            Back: back || '',
            Extra: extra || '',
            Source: source,
          },
          tags,
          options: {
            allowDuplicate: false,
            duplicateScope: 'deck',
          },
        });
      }
    }

    // Check for duplicates
    const canAdd = await this.canAddNotes(notes);

    // Filter notes that can be added
    const notesToAdd = notes.filter((_, i) => canAdd[i]);
    const duplicateCount = notes.length - notesToAdd.length;

    // Add notes
    let successCount = 0;
    let failedCount = 0;
    const noteIds: number[] = [];

    if (notesToAdd.length > 0) {
      const results = await this.addNotes(notesToAdd);

      for (const result of results) {
        if (result !== null) {
          successCount++;
          noteIds.push(result);
        } else {
          failedCount++;
        }
      }
    }

    return {
      success: successCount,
      failed: failedCount,
      duplicates: duplicateCount,
      noteIds,
    };
  }
}

// Export singleton instance
export const ankiConnect = new AnkiConnectClient();

export default AnkiConnectClient;
