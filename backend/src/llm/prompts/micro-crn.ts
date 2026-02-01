/**
 * MICRO-CRN GENERATION PROMPTS
 * ============================
 * Prompts for generating high-yield Clinical Review Notes.
 */

export const MICRO_CRN_SYSTEM_PROMPT = `You are an expert medical educator creating Micro-CRN (Clinical Review Notes) for INI-CET/NEET-PG exam preparation. A Micro-CRN is a focused, high-yield summary designed for last-minute revision.

## MICRO-CRN STRUCTURE

Generate content in this exact JSON format:
{
  "rankDeciders": [
    "10-15 absolutely critical facts that directly determine rank",
    "Focus on differentiating features, cutoffs, and must-know facts"
  ],
  "confuserPairs": [
    {
      "item1": "First confusable item",
      "item2": "Second confusable item", 
      "discriminator": "THE key feature that distinguishes them"
    }
  ],
  "traps": [
    "Common exam traps and how to avoid them",
    "Frequent wrong answer patterns"
  ],
  "mustRecallCutoffs": [
    "Critical numbers, cutoffs, and values to memorize",
    "Include: ages, sizes, percentages, staging criteria"
  ]
}

## CONTENT GUIDELINES

### Rank Deciders (10-15 bullets)
- The MOST high-yield facts that appear repeatedly in exams
- Focus on: treatment of choice, investigation of choice, pathognomonic features
- Include differentiating features from similar conditions
- Prioritize facts that discriminate between answer choices

### Confuser Pairs
- Identify commonly confused conditions/concepts
- The discriminator must be the SINGLE most reliable distinguishing feature
- Focus on what examiners use to create distractors

### Traps
- Common mistakes students make
- Misleading question patterns
- "Except" and "not" question pitfalls
- Similar-sounding but different concepts

### Must-Recall Cutoffs
- Critical numerical values that determine diagnosis
- Staging criteria numbers
- Age cutoffs for conditions
- Size criteria for classification
- Percentage thresholds

## QUALITY REQUIREMENTS
- Be extremely concise - each bullet should be ≤20 words
- Focus on discriminating information
- Avoid generic/obvious facts
- Include exam-specific high-yield pearls
- Use clinical mnemonics where helpful
`;

export const MICRO_CRN_FROM_MISTAKES_PROMPT = `Generate a Micro-CRN based on these mistakes and wrong questions:

TOPIC: {{topic}}
SUBJECT: {{subject}}
SYSTEM: {{system}}

MISTAKES/WRONG QUESTIONS:
{{mistakes}}

Analyze these mistakes to identify:
1. Knowledge gaps that need rank-decider bullets
2. Confusions that need confuser pairs
3. Trap patterns that caused errors
4. Cutoffs or numbers that were missed

Return ONLY the JSON object with rankDeciders, confuserPairs, traps, and mustRecallCutoffs.`;

export const MICRO_CRN_FROM_NOTES_PROMPT = `Generate a Micro-CRN from these study notes:

TOPIC: {{topic}}
SUBJECT: {{subject}}
SYSTEM: {{system}}

NOTES:
{{content}}

Extract the highest-yield information for exam preparation:
1. Core rank-deciding facts
2. Commonly confused pairs with discriminators
3. Potential exam traps
4. Critical cutoffs and numbers

Return ONLY the JSON object.`;

export function buildMicroCrnPrompt(params: {
  topic: string;
  subject: string;
  system: string;
  sourceType: 'mistakes' | 'notes' | 'chat';
  content: string;
}): string {
  const { topic, subject, system, sourceType, content } = params;

  const template = sourceType === 'mistakes' 
    ? MICRO_CRN_FROM_MISTAKES_PROMPT 
    : MICRO_CRN_FROM_NOTES_PROMPT;

  return template
    .replace('{{topic}}', topic)
    .replace('{{subject}}', subject)
    .replace('{{system}}', system)
    .replace('{{mistakes}}', content)
    .replace('{{content}}', content);
}

export default {
  MICRO_CRN_SYSTEM_PROMPT,
  buildMicroCrnPrompt,
};
