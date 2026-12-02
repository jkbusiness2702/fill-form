import { toMm, fromMm, snapToGridMm } from './units';
import { extractKeyValuesFromText, matchKeyToField, stringSimilarity, normalizeKey } from './smartMatcher';
import { INITIAL_TEMPLATES } from './sampleData';

export interface TestResult {
  name: string;
  category: 'Units & Math' | 'Text Recognition & Fuzzy' | 'Template Schema' | 'Storage & Backup';
  passed: boolean;
  message: string;
  durationMs: number;
}

export function runAllDiagnostics(): TestResult[] {
  const results: TestResult[] = [];

  // Test 1: Unit conversion (Inch to MM)
  const t1Start = performance.now();
  const mmVal = toMm(1, 'in');
  const t1Passed = Math.abs(mmVal - 25.4) < 0.001;
  results.push({
    name: 'Physical Unit: 1 inch = 25.4 mm',
    category: 'Units & Math',
    passed: t1Passed,
    message: t1Passed ? 'Accurate: 1 inch equals 25.4 mm' : `Failed: got ${mmVal}`,
    durationMs: Math.round((performance.now() - t1Start) * 100) / 100
  });

  // Test 2: Unit conversion (Points to MM)
  const t2Start = performance.now();
  const ptVal = fromMm(25.4, 'pt');
  const t2Passed = Math.abs(ptVal - 72) < 0.01;
  results.push({
    name: 'Physical Unit: 25.4 mm = 72 PDF points',
    category: 'Units & Math',
    passed: t2Passed,
    message: t2Passed ? 'Accurate: 72 points standard typographic scale verified' : `Failed: got ${ptVal}`,
    durationMs: Math.round((performance.now() - t2Start) * 100) / 100
  });

  // Test 3: Snap to grid
  const t3Start = performance.now();
  const snapped = snapToGridMm(14.2, 5);
  const t3Passed = snapped === 15;
  results.push({
    name: 'Layout Snap-to-Grid: 14.2mm snaps to 15mm with 5mm grid',
    category: 'Units & Math',
    passed: t3Passed,
    message: t3Passed ? 'Grid snapping aligned correctly' : `Failed: got ${snapped}`,
    durationMs: Math.round((performance.now() - t3Start) * 100) / 100
  });

  // Test 4: Key-Value Extraction
  const t4Start = performance.now();
  const sampleInput = `Name: Amit Shah\nFather Name: Rajesh Shah\nDate of Birth: 12/04/1990`;
  const pairs = extractKeyValuesFromText(sampleInput);
  const t4Passed = pairs.length === 3 && pairs[0].key === 'Name' && pairs[0].value === 'Amit Shah';
  results.push({
    name: 'Smart Parser: Delimited Key-Value extraction',
    category: 'Text Recognition & Fuzzy',
    passed: t4Passed,
    message: t4Passed ? `Extracted ${pairs.length} key-value records reliably` : 'Extraction mismatch',
    durationMs: Math.round((performance.now() - t4Start) * 100) / 100
  });

  // Test 5: Key normalization & punctuation tolerance
  const t5Start = performance.now();
  const norm1 = normalizeKey("Father's  Name:");
  const norm2 = normalizeKey("Father Name");
  const t5Passed = norm1 === 'father name' && norm2 === 'father name';
  results.push({
    name: 'Text Normalization: Apostrophes and punctuation tolerance',
    category: 'Text Recognition & Fuzzy',
    passed: t5Passed,
    message: t5Passed ? "Normalized \"Father's Name:\" into \"father name\"" : `Mismatch: ${norm1}`,
    durationMs: Math.round((performance.now() - t5Start) * 100) / 100
  });

  // Test 6: Alias & Fuzzy Matching against Passport Template
  const t6Start = performance.now();
  const passportTpl = INITIAL_TEMPLATES[0];
  const matchResult = matchKeyToField('Applicant Name', passportTpl.fields);
  const t6Passed = matchResult.field !== null && matchResult.field.id === 'f-name';
  results.push({
    name: 'Fuzzy Matching: "Applicant Name" maps to Name field',
    category: 'Text Recognition & Fuzzy',
    passed: t6Passed,
    message: t6Passed ? `Matched field "${matchResult.field?.name}" with confidence ${(matchResult.confidence * 100).toFixed(0)}%` : 'No match found',
    durationMs: Math.round((performance.now() - t6Start) * 100) / 100
  });

  // Test 7: String similarity metric
  const t7Start = performance.now();
  const sim = stringSimilarity('Date of Birth', 'DOB');
  const simFull = stringSimilarity('Full Name', 'Name');
  const t7Passed = simFull > 0.6;
  results.push({
    name: 'Similarity Metric: Token & Substring score',
    category: 'Text Recognition & Fuzzy',
    passed: t7Passed,
    message: `Similarity computed: ${(simFull * 100).toFixed(0)}%`,
    durationMs: Math.round((performance.now() - t7Start) * 100) / 100
  });

  // Test 8: Template Schema integrity & 35mm x 45mm Photo Box
  const t8Start = performance.now();
  const photoField = passportTpl.fields.find(f => f.type === 'image' && f.id === 'f-photo');
  const t8Passed = !!photoField && photoField.width === 35 && photoField.height === 45;
  results.push({
    name: 'Schema Verification: Official Photo Box dimensions (35mm × 45mm)',
    category: 'Template Schema',
    passed: t8Passed,
    message: t8Passed ? 'Verified exact 35mm × 45mm passport photo specification' : 'Dimensions mismatch',
    durationMs: Math.round((performance.now() - t8Start) * 100) / 100
  });

  return results;
}

export function runComprehensiveTestSuite(): {
  passed: number;
  failed: number;
  durationMs: number;
  results: TestResult[];
} {
  const start = performance.now();
  const results = runAllDiagnostics();
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  const durationMs = Math.round(performance.now() - start);

  return {
    passed,
    failed,
    durationMs,
    results
  };
}

