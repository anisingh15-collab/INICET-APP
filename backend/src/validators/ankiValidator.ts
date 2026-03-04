/**
 * ANKI CSV VALIDATOR
 * ===================
 * Strict validation of Anki CSV output according to spec.
 * This is a CRITICAL component - all generated cards must pass.
 */

// Constants from spec
const ANKI_DELIMITER = '|';
const ANKI_FIELD_COUNT = 4;
const MAX_CLOZES_PER_CARD = 5;

// Regex patterns
const CLOZE_REGEX = /\{\{c(\d+)::([^}]+?)(?:::([^}]+))?\}\}/g;
const HIERARCHICAL_TAG_REGEX = /::/;

// Required tags
const REQUIRED_TYPE_TAGS = ['Type::Cloze', 'Type::QA'];

// Cue patterns that should NOT be clozed
const CUE_PATTERNS = [
  /treatment of choice/i,
  /drug of choice/i,
  /first[- ]line/i,
  /gold standard/i,
  /investigation of choice/i,
  /most common/i,
  /most specific/i,
  /most sensitive/i,
  /pathognomonic/i,
  /diagnostic of/i,
  /classified as/i,
  /types? of/i,
  /causes? of/i,
  /features? of/i,
  /signs? of/i,
  /symptoms? of/i,
  /is defined as/i,
  /is characterized by/i,
  /is caused by/i,
];

export interface ParsedCloze {
  full: string;
  number: number;
  answer: string;
  hint?: string;
  startIndex: number;
  endIndex: number;
}

export interface ParsedCard {
  lineNumber: number;
  raw: string;
  front: string;
  back: string;
  extra: string;
  tags: string;
  parsedTags: string[];
  clozes: ParsedCloze[];
}

export interface ValidationError {
  line: number;
  field?: string;
  error: string;
  severity: 'error' | 'critical';
}

export interface ValidationWarning {
  line: number;
  field?: string;
  warning: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  cardCount: number;
  parsedCards: ParsedCard[];
}

/**
 * Parse a single CSV line into card fields
 */
function parseLine(line: string, lineNumber: number): ParsedCard | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Split by delimiter, but handle escaped delimiters
  const fields = trimmed.split(ANKI_DELIMITER);
  
  // If we have more than 4 fields due to | in content, rejoin
  if (fields.length > ANKI_FIELD_COUNT) {
    // Assume extra | are in the Extra field (3rd field)
    const front = fields[0];
    const back = fields[1];
    const tags = fields[fields.length - 1];
    const extra = fields.slice(2, -1).join(ANKI_DELIMITER);
    
    return parseFields(front, back, extra, tags, lineNumber, trimmed);
  }

  if (fields.length < ANKI_FIELD_COUNT) {
    return {
      lineNumber,
      raw: trimmed,
      front: fields[0] || '',
      back: fields[1] || '',
      extra: fields[2] || '',
      tags: fields[3] || '',
      parsedTags: [],
      clozes: [],
    };
  }

  return parseFields(fields[0], fields[1], fields[2], fields[3], lineNumber, trimmed);
}

function parseFields(
  front: string,
  back: string,
  extra: string,
  tags: string,
  lineNumber: number,
  raw: string
): ParsedCard {
  const parsedTags = tags.trim().split(/\s+/).filter(Boolean);
  
  // Extract all clozes from front and back
  const allContent = front + ' ' + back;
  const clozes: ParsedCloze[] = [];
  
  let match;
  const regex = new RegExp(CLOZE_REGEX.source, 'g');
  while ((match = regex.exec(allContent)) !== null) {
    clozes.push({
      full: match[0],
      number: parseInt(match[1], 10),
      answer: match[2],
      hint: match[3],
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  return {
    lineNumber,
    raw,
    front: front.trim(),
    back: back.trim(),
    extra: extra.trim(),
    tags: tags.trim(),
    parsedTags,
    clozes,
  };
}

/**
 * Validate schema: exactly 4 bar-delimited fields
 */
function validateSchema(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];
  const fieldCount = card.raw.split(ANKI_DELIMITER).length;

  // Allow for | in Extra field by checking minimum
  if (fieldCount < ANKI_FIELD_COUNT) {
    errors.push({
      line: card.lineNumber,
      error: `Invalid field count: expected ${ANKI_FIELD_COUNT} fields (Front|Back|Extra|Tags), got ${fieldCount}`,
      severity: 'critical',
    });
  }

  return errors;
}

/**
 * Validate Type tag requirement
 */
function validateTypeTag(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];

  const hasTypeCloze = card.parsedTags.includes('Type::Cloze');
  const hasTypeQA = card.parsedTags.includes('Type::QA');
  const frontHasCloze = new RegExp(CLOZE_REGEX.source, 'g').test(card.front);
  const backHasCloze = new RegExp(CLOZE_REGEX.source, 'g').test(card.back);

  if (!hasTypeCloze && !hasTypeQA) {
    errors.push({
      line: card.lineNumber,
      field: 'tags',
      error: 'Missing required tag: Type::Cloze or Type::QA',
      severity: 'critical',
    });
  }

  // Front-field clozes require a cloze card type.
  if (frontHasCloze && !hasTypeCloze) {
    errors.push({
      line: card.lineNumber,
      field: 'tags',
      error: 'Card contains cloze deletions but missing Type::Cloze tag',
      severity: 'error',
    });
  }

  // QA cards are valid when the answer is clozed in the back field only.
  if (backHasCloze && !frontHasCloze && !hasTypeCloze && !hasTypeQA) {
    errors.push({
      line: card.lineNumber,
      field: 'tags',
      error: 'Back-cloze cards must include Type::QA or Type::Cloze',
      severity: 'error',
    });
  }

  return errors;
}

/**
 * Validate hierarchical tags
 */
function validateHierarchicalTags(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];

  const hasHierarchical = card.parsedTags.some(tag => 
    HIERARCHICAL_TAG_REGEX.test(tag)
  );

  if (!hasHierarchical) {
    errors.push({
      line: card.lineNumber,
      field: 'tags',
      error: 'At least one tag must be hierarchical (contain ::)',
      severity: 'error',
    });
  }

  // Check for Source tag
  const hasSource = card.parsedTags.some(tag => tag.startsWith('Source::'));
  if (!hasSource) {
    errors.push({
      line: card.lineNumber,
      field: 'tags',
      error: 'Missing required Source:: tag',
      severity: 'error',
    });
  }

  return errors;
}

/**
 * Validate cloze syntax
 */
function validateClozeSyntax(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];

  // Check for malformed cloze syntax
  const malformedRegex = /\{\{c\d*:?:?[^}]*\}?\}?/g;
  const allContent = card.front + ' ' + card.back;
  
  // Find potential clozes that don't match proper format
  const potentialClozes = allContent.match(/\{\{[^}]+\}\}/g) || [];
  const validClozes = card.clozes.map(c => c.full);
  
  for (const potential of potentialClozes) {
    if (!validClozes.includes(potential)) {
      // Check if it looks like an attempted cloze
      if (potential.includes('c') && potential.includes('::')) {
        errors.push({
          line: card.lineNumber,
          field: 'front/back',
          error: `Malformed cloze syntax: "${potential}". Use format: {{c1::answer}} or {{c1::answer::hint}}`,
          severity: 'error',
        });
      }
    }
  }

  // Check for unclosed clozes
  const unclosedRegex = /\{\{c\d+::[^}]*$/;
  if (unclosedRegex.test(allContent)) {
    errors.push({
      line: card.lineNumber,
      field: 'front/back',
      error: 'Unclosed cloze deletion found',
      severity: 'critical',
    });
  }

  return errors;
}

/**
 * Validate cloze count (max 5)
 */
function validateClozeCount(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];

  if (card.clozes.length > MAX_CLOZES_PER_CARD) {
    errors.push({
      line: card.lineNumber,
      error: `Too many clozes: ${card.clozes.length} (max ${MAX_CLOZES_PER_CARD}). Split into multiple cards.`,
      severity: 'error',
    });
  }

  return errors;
}

/**
 * Validate cloze numbering (should be sequential)
 */
function validateClozeNumbering(card: ParsedCard): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  if (card.clozes.length === 0) return warnings;

  const numbers = card.clozes.map(c => c.number).sort((a, b) => a - b);
  const unique = [...new Set(numbers)];

  // Check if starts at 1
  if (unique[0] !== 1) {
    warnings.push({
      line: card.lineNumber,
      warning: `Cloze numbering should start at 1, found: c${unique[0]}`,
    });
  }

  // Check for gaps
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] !== unique[i - 1] + 1) {
      warnings.push({
        line: card.lineNumber,
        warning: `Gap in cloze numbering: c${unique[i - 1]} to c${unique[i]}`,
      });
      break;
    }
  }

  return warnings;
}

/**
 * Validate cue preservation (cue words should not be clozed)
 */
function validateCuePreservation(card: ParsedCard): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  for (const cloze of card.clozes) {
    const answer = cloze.answer.toLowerCase();
    
    for (const pattern of CUE_PATTERNS) {
      if (pattern.test(answer)) {
        warnings.push({
          line: card.lineNumber,
          warning: `Cue phrase "${cloze.answer}" should not be clozed. Cloze the answer, not the question.`,
        });
        break;
      }
    }
  }

  return warnings;
}

/**
 * Validate non-empty front
 */
function validateNonEmptyFront(card: ParsedCard): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!card.front || card.front.trim().length === 0) {
    errors.push({
      line: card.lineNumber,
      field: 'front',
      error: 'Front field cannot be empty',
      severity: 'critical',
    });
  }

  return errors;
}

/**
 * Validate card has actual content (not just cloze markers)
 */
function validateMeaningfulContent(card: ParsedCard): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Remove clozes and check remaining content
  const frontWithoutClozes = card.front.replace(CLOZE_REGEX, '').trim();
  
  if (frontWithoutClozes.length < 10) {
    warnings.push({
      line: card.lineNumber,
      field: 'front',
      warning: 'Front field has very little context outside of clozes',
    });
  }

  return warnings;
}

/**
 * Main validation function
 */
export function validateAnkiCSV(csvContent: string): ValidationResult {
  const lines = csvContent.split('\n').filter(line => line.trim());
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  const parsedCards: ParsedCard[] = [];

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const card = parseLine(lines[i], lineNumber);
    
    if (!card) continue;
    
    parsedCards.push(card);

    // Run all validations
    errors.push(...validateSchema(card));
    errors.push(...validateTypeTag(card));
    errors.push(...validateHierarchicalTags(card));
    errors.push(...validateClozeSyntax(card));
    errors.push(...validateClozeCount(card));
    errors.push(...validateNonEmptyFront(card));
    
    warnings.push(...validateClozeNumbering(card));
    warnings.push(...validateCuePreservation(card));
    warnings.push(...validateMeaningfulContent(card));
  }

  // Check for empty input
  if (parsedCards.length === 0) {
    errors.push({
      line: 0,
      error: 'No valid cards found in CSV content',
      severity: 'critical',
    });
  }

  // Determine if valid (no critical errors or regular errors)
  const hasCritical = errors.some(e => e.severity === 'critical');
  const hasErrors = errors.length > 0;

  return {
    isValid: !hasCritical && !hasErrors,
    errors,
    warnings,
    cardCount: parsedCards.length,
    parsedCards,
  };
}

/**
 * Quick validation for a single card (for preview)
 */
export function validateSingleCard(cardLine: string): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const result = validateAnkiCSV(cardLine);
  
  return {
    valid: result.isValid,
    errors: result.errors.map(e => e.error),
    warnings: result.warnings.map(w => w.warning),
  };
}

/**
 * Format validation result for API response
 */
export function formatValidationResult(result: ValidationResult): {
  isValid: boolean;
  errors: Array<{ line: number; error: string }>;
  warnings: Array<{ line: number; warning: string }>;
  cardCount: number;
} {
  return {
    isValid: result.isValid,
    errors: result.errors.map(e => ({ line: e.line, error: e.error })),
    warnings: result.warnings.map(w => ({ line: w.line, warning: w.warning })),
    cardCount: result.cardCount,
  };
}

export default {
  validateAnkiCSV,
  validateSingleCard,
  formatValidationResult,
};
