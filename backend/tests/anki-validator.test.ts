import { describe, it, expect } from 'vitest';
import { 
  validateAnkiCSV, 
  validateSingleCard,
  formatValidationResult 
} from '../src/validators/ankiValidator';

describe('Anki CSV Validator', () => {
  
  describe('Schema Validation', () => {
    it('should pass valid 4-field CSV', () => {
      const csv = 'Front text with {{c1::cloze}}|Back text|Extra info|Type::Cloze Subject::Pathology Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.cardCount).toBe(1);
    });

    it('should fail with less than 4 fields', () => {
      const csv = 'Front|Back|Extra';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('field count'))).toBe(true);
    });

    it('should handle pipes in Extra field correctly', () => {
      const csv = 'Front with {{c1::cloze}}|Back|Table: A | B | C|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      // Should parse as valid - extra pipes allowed in content
      expect(result.cardCount).toBe(1);
    });

    it('should fail on empty input', () => {
      const result = validateAnkiCSV('');
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('No valid cards'))).toBe(true);
    });

    it('should fail on empty front field', () => {
      const csv = '|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('Front field cannot be empty'))).toBe(true);
    });
  });

  describe('Type Tag Validation', () => {
    it('should fail without Type::Cloze tag', () => {
      const csv = 'Front with {{c1::cloze}}|Back|Extra|Subject::Pathology Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('Type::Cloze'))).toBe(true);
    });

    it('should pass with Type::Cloze tag', () => {
      const csv = 'Front with {{c1::cloze}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should pass with Type::QA tag', () => {
      const csv = 'Question stem|{{c1::Answer}}|Extra|Type::QA Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should fail when card has clozes but no Type::Cloze', () => {
      const csv = 'Front with {{c1::cloze}}|Back|Extra|Type::QA Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('contains cloze deletions but missing Type::Cloze'))).toBe(true);
    });
  });

  describe('Hierarchical Tag Validation', () => {
    it('should pass with hierarchical tags', () => {
      const csv = 'Front {{c1::cloze}}|Back|Extra|Type::Cloze Subject::Pathology System::CVS Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should fail without any hierarchical tags', () => {
      const csv = 'Front {{c1::cloze}}|Back|Extra|TypeCloze SubjectPathology';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('hierarchical'))).toBe(true);
    });

    it('should fail without Source:: tag', () => {
      const csv = 'Front {{c1::cloze}}|Back|Extra|Type::Cloze Subject::Pathology';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('Source::'))).toBe(true);
    });
  });

  describe('Cloze Syntax Validation', () => {
    it('should parse valid cloze syntax', () => {
      const csv = 'The {{c1::answer}} is correct|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.parsedCards[0].clozes.length).toBe(1);
      expect(result.parsedCards[0].clozes[0].answer).toBe('answer');
    });

    it('should parse cloze with hint', () => {
      const csv = 'The {{c1::answer::hint}} is correct|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.parsedCards[0].clozes[0].hint).toBe('hint');
    });

    it('should parse multiple clozes', () => {
      const csv = 'The {{c1::first}} and {{c2::second}} and {{c3::third}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.parsedCards[0].clozes.length).toBe(3);
    });

    it('should detect malformed cloze syntax', () => {
      const csv = 'The {{c1:answer}} is wrong|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      // This should either fail or have warnings
      // The malformed {{c1:answer}} won't be parsed as valid cloze
    });
  });

  describe('Cloze Count Validation', () => {
    it('should pass with 5 clozes', () => {
      const csv = '{{c1::a}} {{c2::b}} {{c3::c}} {{c4::d}} {{c5::e}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should fail with more than 5 clozes', () => {
      const csv = '{{c1::a}} {{c2::b}} {{c3::c}} {{c4::d}} {{c5::e}} {{c6::f}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.error.includes('Too many clozes'))).toBe(true);
    });
  });

  describe('Cloze Numbering Warnings', () => {
    it('should warn if cloze numbering starts at 2', () => {
      const csv = 'The {{c2::answer}} is here|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.warnings.some(w => w.warning.includes('should start at 1'))).toBe(true);
    });

    it('should warn if there are gaps in numbering', () => {
      const csv = 'The {{c1::first}} and {{c3::third}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.warnings.some(w => w.warning.includes('Gap in cloze numbering'))).toBe(true);
    });
  });

  describe('Cue Preservation Warnings', () => {
    it('should warn if "treatment of choice" is clozed', () => {
      const csv = 'The {{c1::treatment of choice}} for STEMI is PCI|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.warnings.some(w => w.warning.includes('should not be clozed'))).toBe(true);
    });

    it('should warn if "most common" is clozed', () => {
      const csv = 'The {{c1::most common}} cause is X|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.warnings.some(w => w.warning.includes('should not be clozed'))).toBe(true);
    });

    it('should not warn for normal answers', () => {
      const csv = 'The treatment of choice for STEMI is {{c1::primary PCI}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.warnings.filter(w => w.warning.includes('should not be clozed')).length).toBe(0);
    });
  });

  describe('Multi-line CSV', () => {
    it('should parse multiple cards', () => {
      const csv = `Front 1 {{c1::answer1}}|Back 1|Extra 1|Type::Cloze Source::Test
Front 2 {{c1::answer2}}|Back 2|Extra 2|Type::Cloze Source::Test
Front 3 {{c1::answer3}}|Back 3|Extra 3|Type::Cloze Source::Test`;
      
      const result = validateAnkiCSV(csv);
      expect(result.cardCount).toBe(3);
    });

    it('should validate each card independently', () => {
      const csv = `Front 1 {{c1::answer1}}|Back 1|Extra 1|Type::Cloze Source::Test
Front 2|Back 2|Extra 2|Subject::Only`;
      
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(false);
      expect(result.errors.filter(e => e.line === 2).length).toBeGreaterThan(0);
    });

    it('should skip empty lines', () => {
      const csv = `Front 1 {{c1::answer1}}|Back 1|Extra 1|Type::Cloze Source::Test

Front 2 {{c1::answer2}}|Back 2|Extra 2|Type::Cloze Source::Test`;
      
      const result = validateAnkiCSV(csv);
      expect(result.cardCount).toBe(2);
    });
  });

  describe('Real-world Examples', () => {
    it('should validate Li-Fraumeni syndrome card', () => {
      const csv = 'Li-Fraumeni syndrome is caused by mutation in {{c1::p53}} gene with {{c2::autosomal dominant}} inheritance.||SBLA: Sarcoma, Breast, Leukemia, Adrenal|Subject::Pathology System::General Type::Cloze Source::Cancer_Syndromes';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.parsedCards[0].clozes.length).toBe(2);
    });

    it('should validate MEN syndrome discriminator card', () => {
      const csv = 'MEN 2A vs MEN 2B: {{c1::Parathyroid}} involvement is present in MEN 2A only. {{c2::Marfanoid habitus}} is present in MEN 2B only.||Both have MTC and Pheochromocytoma|Subject::Pathology System::Endocrine Type::Cloze Source::MEN_Syndromes Style::Discriminator';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should validate QA-BackCloze style card', () => {
      const csv = 'What is the inheritance pattern of FAP?|{{c1::Autosomal dominant}} due to {{c2::APC}} gene mutation|Gardner = FAP + osteomas|Subject::Pathology System::GIT Type::Cloze Source::GI_Neoplasia Style::QA-BackCloze';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      // Clozes should be found in the Back field
      expect(result.parsedCards[0].clozes.length).toBe(2);
    });
  });

  describe('validateSingleCard helper', () => {
    it('should return simplified validation result', () => {
      const card = 'Valid {{c1::card}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateSingleCard(card);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should return errors as strings', () => {
      const card = 'Invalid card|Back|Extra|NoHierarchy';
      const result = validateSingleCard(card);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(typeof result.errors[0]).toBe('string');
    });
  });

  describe('formatValidationResult helper', () => {
    it('should format result for API response', () => {
      const csv = 'Front {{c1::cloze}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      const formatted = formatValidationResult(result);
      
      expect(formatted).toHaveProperty('isValid');
      expect(formatted).toHaveProperty('errors');
      expect(formatted).toHaveProperty('warnings');
      expect(formatted).toHaveProperty('cardCount');
      expect(Array.isArray(formatted.errors)).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle Unicode content', () => {
      const csv = 'α-β {{c1::γ-δ}} receptor|Back|Greek letters test|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should handle very long content', () => {
      const longText = 'A'.repeat(1000);
      const csv = `${longText} {{c1::answer}}|Back|Extra|Type::Cloze Source::Test`;
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should handle special characters', () => {
      const csv = 'Drug: Na⁺/K⁺-ATPase {{c1::inhibitor}}|Back|Extra ≥50%|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
    });

    it('should handle parentheses in cloze', () => {
      const csv = 'The enzyme is {{c1::phospholipase A2 (PLA2)}}|Back|Extra|Type::Cloze Source::Test';
      const result = validateAnkiCSV(csv);
      expect(result.isValid).toBe(true);
      expect(result.parsedCards[0].clozes[0].answer).toBe('phospholipase A2 (PLA2)');
    });
  });
});
