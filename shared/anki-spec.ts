// ============================================
// ANKI CSV SPECIFICATION - STRICT COMPLIANCE
// ============================================
// This spec is NON-NEGOTIABLE. All generated cards MUST comply.

/**
 * CSV FORMAT
 * -----------
 * - Delimiter: | (vertical bar/pipe)
 * - Fields: Front | Back | Extra | Tags
 * - NO header row
 * - All fields required (can be empty string for Back/Extra)
 * - NO quotes around fields unless field contains delimiter
 */

export const ANKI_DELIMITER = '|';
export const ANKI_FIELD_COUNT = 4;

/**
 * CLOZE SYNTAX
 * ------------
 * - Format: {{c1::answer}} or {{c1::answer::hint}}
 * - Cloze numbers: c1, c2, c3... (sequential)
 * - Maximum 5 clozes per card (split if more needed)
 * - NEVER cloze the cue/prompt - only cloze the answer
 */

export const CLOZE_REGEX = /\{\{c(\d+)::([^}]+?)(?:::([^}]+))?\}\}/g;
export const MAX_CLOZES_PER_CARD = 5;

/**
 * TAG REQUIREMENTS
 * ----------------
 * - MUST be hierarchical with at least one ::
 * - MUST include Type::Cloze for all cloze cards
 * - MUST include Source::<topic or page>
 * - Tags separated by space
 * - No spaces within individual tags (use underscores)
 */

export const REQUIRED_TAGS = {
  TYPE_CLOZE: 'Type::Cloze',
  TYPE_QA: 'Type::QA',
};

export const TAG_PREFIXES = {
  SUBJECT: 'Subject',
  SYSTEM: 'System',
  TYPE: 'Type',
  SOURCE: 'Source',
  STYLE: 'Style',
  PRIORITY: 'Priority',
  EXAM: 'Exam',
};

/**
 * CARD STYLES
 * -----------
 * 1. Standard Cloze: Single concept with cloze deletions
 * 2. Row-Pack Cloze: Table row with multiple clozes
 * 3. Discriminator: A vs B comparison cards
 * 4. Reverse: Item → Category cards
 * 5. QA-BackCloze: Question on front, clozed answer on back
 */

export type CardStyle = 
  | 'Standard'
  | 'RowPack'
  | 'Discriminator'
  | 'Reverse'
  | 'QA-BackCloze'
  | 'TableSummary';

/**
 * VALIDATION RULES
 * ----------------
 * 1. Schema: Exactly 4 bar-delimited fields
 * 2. Type Tag: Must have Type::Cloze or Type::QA
 * 3. Hierarchical Tags: At least one tag with ::
 * 4. Cloze Syntax: Valid {{c#::...}} format
 * 5. Cloze Count: No more than 5 per card
 * 6. Cue Preservation: Cue word not inside cloze
 * 7. No Empty Front: Front field must have content
 */

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  severity: 'error' | 'warning';
  validate: (card: ParsedCard) => ValidationResult;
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

export interface ParsedCloze {
  full: string;
  number: number;
  answer: string;
  hint?: string;
}

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

/**
 * CUE WORDS
 * ---------
 * These words indicate what's being asked and should NOT be clozed.
 * Example: "The treatment of choice for X is {{c1::Y}}"
 * Here "treatment of choice" is the cue, Y is the answer.
 */

export const CUE_PATTERNS = [
  // Question cues
  /^(what|which|who|where|when|how|why)\s/i,
  // Treatment/Drug cues
  /treatment of choice/i,
  /drug of choice/i,
  /first[- ]line treatment/i,
  /gold standard/i,
  /investigation of choice/i,
  /most common/i,
  /most specific/i,
  /most sensitive/i,
  /pathognomonic/i,
  /diagnostic of/i,
  // Classification cues
  /classified as/i,
  /types? of/i,
  /causes? of/i,
  /features? of/i,
  /signs? of/i,
  /symptoms? of/i,
  // Definitional cues
  /is defined as/i,
  /is characterized by/i,
  /is caused by/i,
  /results in/i,
  /leads to/i,
];

/**
 * TABLE/CLASSIFICATION CARD GENERATION
 * ------------------------------------
 * For tables and classifications:
 * 1. Create Row-Pack cards (each row as a card with multiple clozes)
 * 2. Create Discriminator cards (A vs B comparisons)
 * 3. Create Reverse cards (item → category)
 * 4. Include full compact table in Extra field
 */

export interface TableRow {
  category: string;
  items: string[];
}

export interface ClassificationTable {
  title: string;
  headers: string[];
  rows: TableRow[];
}

/**
 * EXAMPLE VALID CARDS
 * -------------------
 */

export const EXAMPLE_CARDS = {
  // Standard Cloze
  standardCloze: {
    front: 'Li-Fraumeni syndrome is caused by mutation in {{c1::p53}} gene with {{c2::autosomal dominant}} inheritance.',
    back: '',
    extra: 'Associated with SBLA: Sarcoma, Breast, Leukemia, Adrenal tumors. Multiple primary tumors in young age.',
    tags: 'Subject::Pathology System::General Type::Cloze Source::Neoplasia Priority::High',
  },

  // Row-Pack Cloze
  rowPackCloze: {
    front: 'MEN Type 1 (Wermer) includes: {{c1::Pituitary adenoma}}, {{c2::Parathyroid hyperplasia}}, {{c3::Pancreatic tumors (gastrinoma/insulinoma)}}',
    back: '',
    extra: 'MEN1 gene (menin) on Chr 11. Remember: 3 Ps - Pituitary, Parathyroid, Pancreas.',
    tags: 'Subject::Pathology System::Endocrine Type::Cloze Source::MEN_Syndromes Style::RowPack',
  },

  // Discriminator Card
  discriminator: {
    front: 'MEN 2A vs MEN 2B: Parathyroid involvement is seen in {{c1::MEN 2A only}}. Marfanoid habitus is seen in {{c2::MEN 2B only}}.',
    back: '',
    extra: 'Both have MTC and Pheochromocytoma. MEN 2A: Parathyroid + MTC + Pheo. MEN 2B: MTC + Pheo + Mucosal neuromas + Marfanoid.',
    tags: 'Subject::Pathology System::Endocrine Type::Cloze Source::MEN_Syndromes Style::Discriminator',
  },

  // QA-BackCloze
  qaBackCloze: {
    front: 'What is the inheritance pattern of Familial Adenomatous Polyposis (FAP)?',
    back: '{{c1::Autosomal dominant}} inheritance due to mutation in {{c2::APC}} gene on chromosome {{c3::5q21}}.',
    extra: 'Gardner syndrome = FAP + osteomas + soft tissue tumors. Turcot syndrome = FAP + CNS tumors.',
    tags: 'Subject::Pathology System::GIT Type::Cloze Source::GI_Neoplasia Style::QA-BackCloze',
  },

  // Reverse Card
  reverseCard: {
    front: '{{c1::Cowden syndrome}} is the cancer syndrome associated with PTEN mutation.',
    back: '',
    extra: 'PTEN = Phosphatase and Tensin Homolog. Causes hamartomas + increased risk of breast, thyroid, endometrial cancer.',
    tags: 'Subject::Pathology System::General Type::Cloze Source::Cancer_Syndromes Style::Reverse',
  },
};

/**
 * CARD GENERATION PROMPTS
 * -----------------------
 * LLM prompts for different card types
 */

export const GENERATION_INSTRUCTIONS = `
You are generating Anki flashcards for INI-CET/NEET-PG/USMLE medical exam preparation.

OUTPUT FORMAT:
- Bar-delimited CSV: Front|Back|Extra|Tags
- NO header row
- One card per line

CLOZE RULES:
1. Use {{c1::answer}} format
2. NEVER cloze the cue/question - only cloze the answer
3. Maximum 5 clozes per card
4. Keep clozes atomic - one concept per cloze

GOOD: "The treatment of choice for acute STEMI is {{c1::primary PCI}}"
BAD: "The {{c1::treatment of choice}} for acute STEMI is primary PCI"

TAG REQUIREMENTS:
1. MUST include Type::Cloze
2. MUST include Subject::<subject> and System::<system>
3. MUST include Source::<topic>
4. Use :: for hierarchy

FOR TABLES/CLASSIFICATIONS:
1. Create Row-Pack cards (one row = one card)
2. Create Discriminator cards for similar items
3. Create Reverse cards (answer → question)
4. Put full compact table in Extra field

FOR CONFUSERS:
Create discriminator cards highlighting the key differentiating feature.

QUALITY REQUIREMENTS:
- High-yield, exam-relevant content only
- Include memory hooks in Extra when helpful
- No fluff or filler content
`;

export default {
  ANKI_DELIMITER,
  ANKI_FIELD_COUNT,
  CLOZE_REGEX,
  MAX_CLOZES_PER_CARD,
  REQUIRED_TAGS,
  TAG_PREFIXES,
  CUE_PATTERNS,
  EXAMPLE_CARDS,
  GENERATION_INSTRUCTIONS,
};
