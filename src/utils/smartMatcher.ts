import { FormTemplate, TemplateField, SmartParseResult, ParsedKeyValuePair } from '../types';

/**
 * Clean and normalize a string key for matching
 * e.g. "1.1 Father's  Name:" -> "father name"
 */
export function normalizeKey(text: string): string {
  let cleaned = text
    .toLowerCase()
    .replace(/^[\d\.\-\)\(\s]+/, '') // strip leading numbers like "1.1 ", "1) "
    .replace(/['’`"]/g, '') // remove apostrophes & quotes
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ') // replace punctuation with space (preserving Unicode letters and marks like Gujarati vowels)
    .replace(/\s+/g, ' ') // collapse spaces
    .trim();

  // Normalize common synonyms
  cleaned = cleaned
    .replace(/\bhouse\s*hold\b/g, 'family')
    .replace(/\bhoh\b/g, 'head of family')
    .replace(/\bgram\s*panchayat\b/g, 'panchayat')
    .replace(/\b(gp|g\s*p)\b/g, 'panchayat')
    .replace(/\b(gramin\s*rozgar\s*guarantee|rozgar\s*guarantee|nrega|mgnrega)\s*card\b/g, 'job card')
    .replace(/\b(gramin\s*rozgar\s*guarantee|rozgar\s*guarantee|nrega|mgnrega)\s*card\s*number\b/g, 'job card number');

  return cleaned;
}

/**
 * Format and distribute characters into segmented box groups (e.g. 13 + 4 for Gujarat Job Card)
 * Ensures that 'GJ' is always present in the boxes as requested.
 */
export function getSegmentedBoxChars(rawVal: string, boxGroups: number[]): string[] {
  if (!rawVal) rawVal = '';

  // If passed an older [11, 4] definition, upgrade to [13, 4] so GJ fits with the 11 digits
  const effectiveBoxGroups =
    boxGroups.length === 2 && boxGroups[0] === 11 && boxGroups[1] === 4
      ? [13, 4]
      : boxGroups;

  const totalBoxes = effectiveBoxGroups.reduce((a, b) => a + b, 0);

  // If input contains '/' (typical in Indian Job Cards like GJ-22-007-017-001/123 or 22-007-017-001/123)
  if (rawVal.includes('/') && effectiveBoxGroups.length === 2) {
    const [p1, p2] = rawVal.split('/');
    let clean1 = p1.replace(/[\-\s]/g, '').toUpperCase();

    // Ensure GJ is always present in the box when user inputs data
    if (!clean1.startsWith('GJ')) {
      clean1 = 'GJ' + clean1;
    }

    let clean2 = p2.replace(/[\-]/g, '');
    if (/^\d+$/.test(clean2) && clean2.length < effectiveBoxGroups[1]) {
      // pad with leading zeros if household code is purely numeric and shorter than 4 digits (e.g. 123 -> 0123)
      clean2 = clean2.padStart(effectiveBoxGroups[1], '0');
    }
    const chars1 = clean1.slice(0, effectiveBoxGroups[0]).split('');
    while (chars1.length < effectiveBoxGroups[0]) chars1.push('');
    const chars2 = clean2.slice(0, effectiveBoxGroups[1]).split('');
    while (chars2.length < effectiveBoxGroups[1]) chars2.push('');
    return [...chars1, ...chars2];
  }

  let clean = rawVal.replace(/[\-\/\s]/g, '').toUpperCase();
  if (!clean.startsWith('GJ')) {
    clean = 'GJ' + clean;
  }

  if (effectiveBoxGroups.length === 2) {
    const g1 = effectiveBoxGroups[0];
    const g2 = effectiveBoxGroups[1];
    const chars1 = clean.slice(0, g1).split('');
    while (chars1.length < g1) chars1.push('');
    const chars2 = clean.slice(g1, g1 + g2).split('');
    while (chars2.length < g2) chars2.push('');
    return [...chars1, ...chars2];
  }

  return clean.split('').slice(0, totalBoxes);
}

/**
 * Standard Levenshtein distance for fuzzy string comparison
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Calculate similarity between 0 and 1
 */
export function stringSimilarity(s1: string, s2: string): number {
  const norm1 = normalizeKey(s1);
  const norm2 = normalizeKey(s2);

  if (norm1 === norm2) return 1.0;
  if (!norm1 || !norm2) return 0.0;

  // Exact substring match
  if (norm1.includes(norm2) || norm2.includes(norm1)) {
    const minLen = Math.min(norm1.length, norm2.length);
    const maxLen = Math.max(norm1.length, norm2.length);
    const ratio = minLen / maxLen;
    // Only grant high confidence if the substring is substantial (>= 60% length)
    if (ratio >= 0.6) {
      return Math.max(0.85, ratio);
    }
    return ratio;
  }

  // Token word match
  const tokens1 = norm1.split(' ').filter(Boolean);
  const tokens2 = norm2.split(' ').filter(Boolean);
  const commonTokens = tokens1.filter(t => tokens2.includes(t));
  if (commonTokens.length > 0) {
    const tokenScore = (2 * commonTokens.length) / (tokens1.length + tokens2.length);
    if (tokenScore >= 0.7) return Math.max(0.75, tokenScore);
  }

  // Edit distance
  const maxLen = Math.max(norm1.length, norm2.length);
  const dist = levenshteinDistance(norm1, norm2);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Helper to clean extracted string (removes surrounding quotes, trailing commas)
 */
function cleanExtractedValue(val: string): string {
  let cleaned = val.trim();
  // Strip trailing comma or semicolon
  cleaned = cleaned.replace(/[,;]+$/, '').trim();
  // Strip surrounding quotes
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.substring(1, cleaned.length - 1).trim();
  }
  return cleaned;
}

function cleanExtractedKey(key: string): string {
  let cleaned = key.trim();
  cleaned = cleaned.replace(/^['"]|['"]$/g, '').trim();
  cleaned = cleaned.replace(/[:=-]+$/, '').trim();
  return cleaned;
}

/**
 * Check if a string contains key-value delimiter (colon, equals, tab, hyphen with spaces, or 2+ spaces)
 */
function findLineDelimiter(line: string): { splitIndex: number; delimLength: number } | null {
  // 1. Colon
  const colonIndex = line.indexOf(':');
  if (colonIndex > 0) return { splitIndex: colonIndex, delimLength: 1 };

  // 2. Equals
  const equalsIndex = line.indexOf('=');
  if (equalsIndex > 0) return { splitIndex: equalsIndex, delimLength: 1 };

  // 3. Tab
  const tabIndex = line.indexOf('\t');
  if (tabIndex > 0) return { splitIndex: tabIndex, delimLength: 1 };

  // 4. Hyphen with spaces: " - "
  const hyphenMatch = line.match(/\s+[-–—]\s+/);
  if (hyphenMatch && hyphenMatch.index !== undefined && hyphenMatch.index > 0) {
    return { splitIndex: hyphenMatch.index, delimLength: hyphenMatch[0].length };
  }

  // 5. Two or more spaces (table column format: "Village   Jeenaj" or "Panchayat   Jeenaj")
  const multiSpaceMatch = line.match(/\s{2,}/);
  if (multiSpaceMatch && multiSpaceMatch.index !== undefined && multiSpaceMatch.index > 0) {
    return { splitIndex: multiSpaceMatch.index, delimLength: multiSpaceMatch[0].length };
  }

  return null;
}

/**
 * Detect Indian MGNREGA / State Job Card Number from anywhere in the text
 * Formats: GJ-22-007-017-001/123, GJ-22-007-032-001/130, GJ 22 007 017 001/123, etc.
 */
export function extractJobCardNumber(text: string): string | null {
  if (!text) return null;
  // Match standard 2-letter state code + segmented numbers + slash + household number
  const match1 = text.match(/\b([A-Z]{2}[-\s]?\d{2}[-\s]?\d{2,4}[-\s]?\d{2,4}[-\s]?\d{2,4}\s*[\/]\s*\d+)\b/i);
  if (match1) {
    return match1[1].replace(/\s+/g, '');
  }
  // Match general GJ followed by hyphens/digits/slashes
  const match2 = text.match(/\b(GJ[-\d\/]{10,})\b/i);
  if (match2) {
    return match2[1].replace(/\s+/g, '');
  }
  return null;
}

/**
 * Clean and format dates into clean format like 12/4/2007 (D/M/YYYY or DD/MM/YYYY)
 * Strips timestamps (e.g. 00:00:00), surrounding labels ("Registration Date:"), etc.
 */
export function cleanDateOnly(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  // 1. Match DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = trimmed.match(/\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})\b/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = dmy[3];
    return `${day}/${month}/${year}`;
  }

  // 2. Match YYYY-MM-DD or YYYY/MM/DD
  const ymd = trimmed.match(/\b(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})\b/);
  if (ymd) {
    const year = ymd[1];
    const month = parseInt(ymd[2], 10);
    const day = parseInt(ymd[3], 10);
    return `${day}/${month}/${year}`;
  }

  // 3. Match 2-digit year DD/MM/YY
  const dmy2 = trimmed.match(/\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})\b/);
  if (dmy2) {
    const day = parseInt(dmy2[1], 10);
    const month = parseInt(dmy2[2], 10);
    let year = parseInt(dmy2[3], 10);
    year = year > 50 ? 1900 + year : 2000 + year;
    return `${day}/${month}/${year}`;
  }

  return null;
}

/**
 * Detect Registration Date from anywhere in pasted text and return only the date like 12/4/2007
 */
export function extractRegistrationDate(text: string): string | null {
  if (!text) return null;

  // Pattern with labels like Registration Date, Date of Registration, Reg Date, Household Registration Date
  const regexes = [
    /(?:Registration\s*Date|Date\s*of\s*Registration|Reg\.?\s*Date|Household\s*Registration\s*Date|Registration\s*Details[\s\S]{0,50}?Date|નોંધણી\s*તારીખ)[\s:=-]+([^\r\n,;]+)/i,
    /(?:Registration\s*Date|Date\s*of\s*Registration|Reg\.?\s*Date|Household\s*Registration\s*Date|નોંધણી\s*તારીખ)[\t\s]{2,}([^\r\n,;]+)/i,
  ];

  for (const rx of regexes) {
    const match = text.match(rx);
    if (match && match[1]) {
      const cleanDate = cleanDateOnly(match[1]);
      if (cleanDate) return cleanDate;
    }
  }

  // Line-by-line inspection
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (
      lineLower.includes('registration date') ||
      lineLower === 'date of registration' ||
      lineLower === 'reg date' ||
      lineLower === 'reg. date' ||
      lineLower === 'household registration date' ||
      lineLower === 'નોંધણી તારીખ'
    ) {
      // Check current line first if it contains date after colon or spaces
      const currentClean = cleanDateOnly(lines[i]);
      if (currentClean) return currentClean;

      // Check next line
      if (i + 1 < lines.length) {
        const nextClean = cleanDateOnly(lines[i + 1]);
        if (nextClean) return nextClean;
      }
    }
  }

  return null;
}

/**
 * Detect Head of Household name from text (ignoring "Head of Household Photo")
 */
export function extractHeadOfHouseholdName(text: string): string | null {
  if (!text) return null;
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const delim = findLineDelimiter(line);
    if (delim) {
      const k = normalizeKey(line.substring(0, delim.splitIndex));
      const v = cleanExtractedValue(line.substring(delim.splitIndex + delim.delimLength));
      if (
        (k === 'head of household' ||
         k === 'household head' ||
         k === 'head of family' ||
         k === 'કુટુંબના વડાનું નામ' ||
         k.includes('head of household')) &&
        v
      ) {
        if (!v.toLowerCase().includes('photo') && !v.toLowerCase().includes('detail')) {
          return v;
        }
      }
    }
  }

  // Regex fallback
  const matches = text.matchAll(/(?:Head\s*of\s*Household|Head\s*of\s*Family|કુટુંબના\s*વડાનું\s*નામ)[\s:=-]+([^\r\n\t]+)/gi);
  for (const m of matches) {
    const val = cleanExtractedValue(m[1]);
    if (val && !val.toLowerCase().includes('photo') && !val.toLowerCase().includes('detail')) {
      return val;
    }
  }

  return null;
}

/**
 * Detect Village name from text
 */
export function extractVillageName(text: string): string | null {
  if (!text) return null;
  const regexes = [
    /(?:Village\s*Name|Village|ગામનું\s*નામ|ગામ)[\s:=-]+([^\r\n\t,;]+)/i,
    /(?:Village\s*Name|Village|ગામનું\s*નામ|ગામ)[\t\s]{2,}([^\r\n\t,;]+)/i,
  ];
  for (const rx of regexes) {
    const m = text.match(rx);
    if (m && m[1]) {
      const val = cleanExtractedValue(m[1]);
      if (val && !val.toLowerCase().includes('detail') && val.length < 60) {
        return val;
      }
    }
  }
  return null;
}

/**
 * Detect Gram Panchayat name from text
 */
export function extractPanchayatName(text: string): string | null {
  if (!text) return null;
  const regexes = [
    /(?:Gram\s*Panchayat|Panchayat\s*Name|Panchayat|ગ્રામ\s*પંચાયત)[\s:=-]+([^\r\n\t,;]+)/i,
    /(?:Gram\s*Panchayat|Panchayat\s*Name|Panchayat|ગ્રામ\s*પંચાયત)[\t\s]{2,}([^\r\n\t,;]+)/i,
  ];
  for (const rx of regexes) {
    const m = text.match(rx);
    if (m && m[1]) {
      const val = cleanExtractedValue(m[1]);
      if (val && !val.toLowerCase().includes('detail') && val.length < 60) {
        return val;
      }
    }
  }
  return null;
}

/**
 * Detect Block (Taluka) name from text
 */
export function extractBlockName(text: string): string | null {
  if (!text) return null;
  const regexes = [
    /(?:Block\s*Name|Block|Taluka|Tehsil|તાલુકો)[\s:=-]+([^\r\n\t,;]+)/i,
    /(?:Block\s*Name|Block|Taluka|Tehsil|તાલુકો)[\t\s]{2,}([^\r\n\t,;]+)/i,
  ];
  for (const rx of regexes) {
    const m = text.match(rx);
    if (m && m[1]) {
      const val = cleanExtractedValue(m[1]);
      if (val && !val.toLowerCase().includes('detail') && val.length < 60) {
        return val;
      }
    }
  }
  return null;
}

/**
 * Detect District name from text
 */
export function extractDistrictName(text: string): string | null {
  if (!text) return null;
  const regexes = [
    /(?:District\s*Name|District|Zilla|જીલ્લો)[\s:=-]+([^\r\n\t,;]+)/i,
    /(?:District\s*Name|District|Zilla|જીલ્લો)[\t\s]{2,}([^\r\n\t,;]+)/i,
  ];
  for (const rx of regexes) {
    const m = text.match(rx);
    if (m && m[1]) {
      const val = cleanExtractedValue(m[1]);
      if (val && !val.toLowerCase().includes('detail') && val.length < 60) {
        return val;
      }
    }
  }
  return null;
}

/**
 * Extract key-value pairs from arbitrary pasted text
 * Supports formats:
 * - JSON { "Name": "Value" }
 * - Tab-separated columns (Excel / Sheets headers + values)
 * - Key: Value
 * - Key - Value
 * - Key = Value
 * - Key \t Value
 * - Key    Value (2+ spaces from web tables)
 * - Alternate line Key \n Value
 */
export function extractKeyValuesFromText(text: string): { key: string; value: string }[] {
  const results: { key: string; value: string }[] = [];
  if (!text) return results;

  const trimmed = text.trim();

  // 1. Try parsing JSON format
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      if (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj)) {
          if (v !== undefined && v !== null) {
            results.push({
              key: cleanExtractedKey(k),
              value: typeof v === 'object' ? JSON.stringify(v) : String(v).trim()
            });
          }
        }
        if (results.length > 0) return results;
      }
    } catch {
      // Not strictly valid JSON, fallback to line parsing
    }
  }

  // Split lines
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // 2. Try Tabular TSV/CSV with header row + data row (e.g. copied from Excel/Sheets)
  if (lines.length >= 2) {
    const isTabDelimited = lines[0].includes('\t') && lines[1].includes('\t');
    if (isTabDelimited) {
      const headers = lines[0].split('\t').map(h => cleanExtractedKey(h));
      const values = lines[1].split('\t').map(v => cleanExtractedValue(v));
      if (headers.length >= 2 && headers.length === values.length) {
        for (let idx = 0; idx < headers.length; idx++) {
          if (headers[idx] && values[idx]) {
            results.push({ key: headers[idx], value: values[idx] });
          }
        }
        if (results.length > 0) return results;
      }
    }
  }

  // 3. Line by line delimiter matching
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const delim = findLineDelimiter(rawLine);

    if (delim) {
      const rawKey = rawLine.substring(0, delim.splitIndex);
      const rawVal = rawLine.substring(delim.splitIndex + delim.delimLength);
      const key = cleanExtractedKey(rawKey);
      const value = cleanExtractedValue(rawVal);

      // Check if this line is actually a 2-column header row
      // (e.g. "GRAMIN ROZGAR GUARANTEE CARD NUMBER    Head of Household")
      // where the next line contains the values ("GJ-22-007-017-001/123    Head of Household Photo")
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1];
        const nextDelim = findLineDelimiter(nextLine);
        const isHeaderLike = (s: string) => {
          const l = s.toLowerCase();
          return (
            l.includes('card') ||
            l.includes('household') ||
            l.includes('rozgar') ||
            l.includes('name') ||
            l.includes('panchayat') ||
            l.includes('village')
          );
        };

        if (isHeaderLike(key) && isHeaderLike(value) && nextDelim) {
          const nextVal1 = cleanExtractedValue(nextLine.substring(0, nextDelim.splitIndex));
          const nextVal2 = cleanExtractedValue(nextLine.substring(nextDelim.splitIndex + nextDelim.delimLength));
          if (nextVal1 && nextVal2) {
            results.push({ key, value: nextVal1 });
            // Do NOT pair 'Head of Household Photo' or ignored items
            if (!nextVal2.toLowerCase().includes('photo') && !isIgnoredKey(value)) {
              results.push({ key: value, value: nextVal2 });
            }
            i++; // skip nextLine
            continue;
          }
        }
      }

      if (key && value) {
        // Negative guard: Never allow 'household' or 'head of household' as the value for a card number key!
        if (key.toLowerCase().includes('card') && value.toLowerCase().includes('household')) {
          continue;
        }
        results.push({ key, value });
        continue;
      }
      if (key && !value) {
        // Line has key with empty value (e.g. "House Number / Address\t")
        // Don't swallow next line if next line has its own key-value pair!
        continue;
      }
    }

    // Secondary heuristic: if line is just "Key", and next line is "Value"
    // Only treat nextLine as value if nextLine itself does NOT contain a key delimiter
    if (i + 1 < lines.length && rawLine.length < 50 && !rawLine.includes('.') && !rawLine.includes(',')) {
      const nextLine = lines[i + 1].trim();
      const nextDelim = findLineDelimiter(nextLine);

      // Don't pair if nextLine is itself a known header label (e.g. "GRAMIN ROZGAR GUARANTEE CARD NUMBER" with "Head of Household")
      const isHeaderLabel = (s: string) => {
        const l = s.toLowerCase();
        return (
          l.includes('household') ||
          l.includes('head of') ||
          l.includes('photo') ||
          l.includes('registration') ||
          l.includes('village') ||
          l.includes('panchayat') ||
          l.includes('district') ||
          l.includes('details')
        );
      };

      if (!nextDelim && nextLine.length < 150 && !isHeaderLabel(nextLine)) {
        results.push({
          key: cleanExtractedKey(rawLine),
          value: cleanExtractedValue(nextLine)
        });
        i++; // skip next line
        continue;
      }
    }
  }

  return results;
}

/**
 * Keys that must be completely ignored when user pastes portal data
 * (e.g. Social Category, Family ID, EPIC No., BPL Family, BPL Family No.,
 * Father / Husband Name, House Number / Address, Head of Household Photo,
 * Household Registration Details, State, Workforce headers)
 */
export function isIgnoredKey(rawKey: string): boolean {
  if (!rawKey) return false;
  const norm = normalizeKey(rawKey);
  return (
    norm.includes('social category') ||
    norm.includes('family id') ||
    norm.includes('epic no') ||
    norm.includes('epic number') ||
    norm.includes('bpl family') ||
    norm.includes('bpl family no') ||
    norm.includes('bpl family number') ||
    norm.includes('father') ||
    norm.includes('husband') ||
    norm.includes('spouse') ||
    norm.includes('mother') ||
    norm.includes('house number') ||
    norm.includes('house no') ||
    norm.includes('household registration details') ||
    norm.includes('registration details') ||
    norm.includes('head of household photo') ||
    norm.includes('household photo') ||
    norm.includes('members of the household eligible for work') ||
    norm.includes('registered workforce members') ||
    norm.includes('e kyc done') ||
    norm.includes('bank post office') ||
    norm.includes('applicant photo') ||
    norm === 'photo' ||
    norm === 'state' ||
    norm === 'sl' ||
    norm === 'sl no' ||
    norm === 'sl' ||
    norm === 'e kyc'
  );
}

export interface WorkforceMember {
  sl: number;
  name: string;
  age: string;
  gender: string;
}

/**
 * Extract registered workforce members table data (Sl., Name, Age, Gender)
 * ignoring section headers like "Members of the Household Eligible for Work"
 */
export function extractWorkforceMembers(text: string): WorkforceMember[] {
  if (!text) return [];
  const members: WorkforceMember[] = [];
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // Strategy 1: Tab-delimited or multi-space line matching
  for (const line of lines) {
    const norm = normalizeKey(line);
    if (
      norm.includes('eligible for work') ||
      norm.includes('registered workforce') ||
      norm.includes('e kyc done') ||
      norm.startsWith('sl name age gender')
    ) {
      continue;
    }

    // Split line by tabs or 2+ spaces
    const parts = line.split(/\t|\s{2,}/).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 4) {
      const p0 = parts[0].replace(/[\.\)]/g, '');
      const sl = parseInt(p0, 10);
      const possibleName = parts[1];
      const possibleAge = parts[2];
      const possibleGender = parts[3];

      if (
        !isNaN(sl) && sl >= 1 && sl <= 20 &&
        possibleName && /[\p{L}]/u.test(possibleName) &&
        !isIgnoredKey(possibleName) &&
        /^\d{1,3}$/.test(possibleAge) &&
        /^(male|female|m|f|સ્ત્રી|પુરૂષ|પુરુષ)$/i.test(possibleGender)
      ) {
        members.push({
          sl,
          name: cleanExtractedValue(possibleName),
          age: possibleAge,
          gender: possibleGender
        });
        continue;
      }
    }

    // Single space or space-delimited regex: e.g. "1 MAKWANA RANCHHODBHAI 28 Male Yes ..."
    const rx = /^\s*(\d{1,2})\b[\t\s]+([A-Za-z\u0A80-\u0AFF\s\.\,\'\-]+?)[\t\s]+(\d{1,3})[\t\s]+(Male|Female|M|F|સ્ત્રી|પુરૂષ|પુરુષ)\b/i;
    const match = line.match(rx);
    if (match) {
      const sl = parseInt(match[1], 10);
      const name = cleanExtractedValue(match[2]);
      const age = match[3];
      const gender = match[4];

      if (!members.some(m => m.sl === sl)) {
        members.push({ sl, name, age, gender });
      }
    }
  }

  if (members.length > 0) return members;

  // Strategy 2: Sequential line scanning (each field on its own line)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cleanNum = line.replace(/[\.\)]/g, '');
    const sl = parseInt(cleanNum, 10);

    if (!isNaN(sl) && sl >= 1 && sl <= 15 && i + 3 < lines.length) {
      const possibleName = lines[i + 1];
      const possibleAge = lines[i + 2];
      const possibleGender = lines[i + 3];

      if (
        /^\d{1,3}$/.test(possibleAge) &&
        /^(male|female|m|f|સ્ત્રી|પુરૂષ|પુરુષ)$/i.test(possibleGender) &&
        /[\p{L}]/u.test(possibleName) &&
        !isIgnoredKey(possibleName) &&
        !possibleName.toLowerCase().includes('eligible') &&
        !possibleName.toLowerCase().includes('workforce')
      ) {
        if (!members.some(m => m.sl === sl)) {
          members.push({
            sl,
            name: cleanExtractedValue(possibleName),
            age: possibleAge,
            gender: possibleGender
          });
          i += 3;
        }
      }
    }
  }

  return members;
}

/**
 * Match a raw key against all template fields
 */
export function matchKeyToField(
  rawKey: string,
  fields: TemplateField[],
  customAliasesMap: Record<string, string[]> = {}
): { field: TemplateField | null; confidence: number } {
  // Explicitly ignore portal fields like Social Category, Family ID, EPIC No, BPL Family
  if (isIgnoredKey(rawKey)) {
    return { field: null, confidence: 0 };
  }

  const normalizedRaw = normalizeKey(rawKey);
  let bestField: TemplateField | null = null;
  let bestScore = 0;

  for (const field of fields) {
    // Only match text fields or image fields
    if (field.type === 'static-text' || field.type === 'divider') continue;

    // 1. Check exact field name / label match
    const normName = normalizeKey(field.name);
    const normLabel = normalizeKey(field.label);

    // Negative guard: "Father / Husband Name" must not match "Head of Family Name" or "Applicant Name"
    if (
      (normalizedRaw.includes('father') || normalizedRaw.includes('husband') || normalizedRaw.includes('spouse') || normalizedRaw.includes('mother')) &&
      !normName.includes('father') && !normName.includes('husband') && !normName.includes('spouse') && !normName.includes('mother')
    ) {
      continue;
    }

    // Direct match: "Registration Date" / "Reg Date" / "Date of Registration" -> "આપ્યા તારીખ" (jc-val-date)
    if (
      (normalizedRaw.includes('registration date') ||
       normalizedRaw.includes('reg date') ||
       normalizedRaw.includes('date of registration') ||
       normalizedRaw.includes('household registration date')) &&
      (field.id === 'jc-val-date' || field.label.includes('આપ્યા તારીખ'))
    ) {
      return { field, confidence: 1.0 };
    }

    if (normalizedRaw === normName || normalizedRaw === normLabel) {
      return { field, confidence: 1.0 };
    }

    const simName = stringSimilarity(normalizedRaw, normName);
    const simLabel = stringSimilarity(normalizedRaw, normLabel);
    let maxFieldScore = Math.max(simName, simLabel);

    // 2. Check built-in aliases
    const builtInAliases = (field as any).aliases;
    if (builtInAliases && Array.isArray(builtInAliases) && builtInAliases.length > 0) {
      for (const alias of builtInAliases) {
        const normAlias = normalizeKey(alias);
        if (normalizedRaw === normAlias) {
          return { field, confidence: 0.98 };
        }
        const simAlias = stringSimilarity(normalizedRaw, normAlias);
        if (simAlias > maxFieldScore) {
          maxFieldScore = simAlias;
        }
      }
    }

    // 3. Check custom user-learned aliases
    const customAliases = customAliasesMap[field.id];
    if (customAliases && customAliases.length > 0) {
      for (const alias of customAliases) {
        const normCustom = normalizeKey(alias);
        if (normalizedRaw === normCustom) {
          return { field, confidence: 0.99 };
        }
        const simCustom = stringSimilarity(normalizedRaw, normCustom);
        if (simCustom > maxFieldScore) {
          maxFieldScore = simCustom;
        }
      }
    }

    if (maxFieldScore > bestScore) {
      bestScore = maxFieldScore;
      bestField = field;
    }
  }

  return {
    field: bestField,
    confidence: bestScore
  };
}

/**
 * Full smart parse pipeline
 */
export function parsePastedContent(
  text: string,
  template: FormTemplate,
  customAliasesMap: Record<string, string[]> = {}
): SmartParseResult {
  const extractedPairs = extractKeyValuesFromText(text);
  const pairs: ParsedKeyValuePair[] = [];
  const unmatchedKeys: string[] = [];
  const fieldValuesMap: Record<string, string> = {};
  const fieldConfidenceMap: Record<string, number> = {};

  for (const { key, value } of extractedPairs) {
    const match = matchKeyToField(key, template.fields, customAliasesMap);

    const isConfident = match.field !== null && match.confidence >= 0.75;

    pairs.push({
      rawKey: key,
      rawValue: value,
      matchedFieldId: match.field ? match.field.id : undefined,
      matchedFieldName: match.field ? match.field.name : undefined,
      confidence: match.confidence,
      isConfident
    });

    if (isConfident && match.field) {
      // Safeguard: Under NO circumstances should 'jc-val-number' or 'jc-val-digits' be assigned
      // words like 'household', 'head of household', or text without digits!
      if (match.field.id === 'jc-val-number' || match.field.id === 'jc-val-digits') {
        const lowerVal = value.toLowerCase();
        if (lowerVal.includes('household') || lowerVal.includes('head') || lowerVal.includes('photo') || !/\d/.test(value)) {
          continue;
        }
      }

      const prevConfidence = fieldConfidenceMap[match.field.id] || 0;

      // Clean date value if this is a date field (like આપ્યા તારીખ / Registration Date)
      let resolvedValue = value;
      if (
        match.field.id === 'jc-val-date' ||
        match.field.label.includes('આપ્યા તારીખ') ||
        match.field.name.toLowerCase().includes('issue date') ||
        key.toLowerCase().includes('date')
      ) {
        const cleaned = cleanDateOnly(value);
        if (cleaned) {
          resolvedValue = cleaned;
        }
      }

      // Only overwrite if this match has higher confidence, or equal confidence and non-empty value
      if (match.confidence >= prevConfidence) {
        fieldValuesMap[match.field.id] = resolvedValue;
        fieldConfidenceMap[match.field.id] = match.confidence;

        // Special synchronization for Job Card fields:
        // When Job Card Number is pasted, immediately populate both the number and the segmented character boxes!
        if (match.field.id === 'jc-val-number' || match.field.id === 'jc-val-digits') {
          fieldValuesMap['jc-val-number'] = resolvedValue;
          fieldValuesMap['jc-val-digits'] = resolvedValue;
          fieldConfidenceMap['jc-val-number'] = match.confidence;
          fieldConfidenceMap['jc-val-digits'] = match.confidence;
        }
      }
    } else {
      if (!isIgnoredKey(key)) {
        unmatchedKeys.push(key);
      }
    }
  }

  // 3. Guaranteed Job Card Number Extraction from entire text
  // Checks if the template has Job Card fields (e.g. tpl-gujarat-job-card)
  const hasJobCardFields = template.fields.some(f => (f.id === 'jc-val-number' || f.id === 'jc-val-digits') && f.type !== 'static-text');
  const detectedJobCardNo = extractJobCardNumber(text);

  if (hasJobCardFields) {
    if (detectedJobCardNo) {
      fieldValuesMap['jc-val-number'] = detectedJobCardNo;
      fieldValuesMap['jc-val-digits'] = detectedJobCardNo;
      fieldConfidenceMap['jc-val-number'] = 1.0;
      fieldConfidenceMap['jc-val-digits'] = 1.0;

      // Also ensure pairs reflect the correct Job Card number
      const jcPair = pairs.find(p => p.matchedFieldId === 'jc-val-number' || p.matchedFieldId === 'jc-val-digits');
      if (jcPair) {
        jcPair.rawValue = detectedJobCardNo;
        jcPair.confidence = 1.0;
        jcPair.isConfident = true;
      }
    }

    // Sanity check: Ensure 'jc-val-number' never contains 'household'
    if (fieldValuesMap['jc-val-number']) {
      const jcVal = fieldValuesMap['jc-val-number'].toLowerCase();
      if (jcVal.includes('household') || jcVal.includes('head') || !/\d/.test(jcVal)) {
        if (detectedJobCardNo) {
          fieldValuesMap['jc-val-number'] = detectedJobCardNo;
          fieldValuesMap['jc-val-digits'] = detectedJobCardNo;
        } else {
          delete fieldValuesMap['jc-val-number'];
          delete fieldValuesMap['jc-val-digits'];
        }
      }
    }
  }

  // Ensure jc-val-digits is ALWAYS in 100% sync with jc-val-number
  if (fieldValuesMap['jc-val-number']) {
    fieldValuesMap['jc-val-digits'] = fieldValuesMap['jc-val-number'];
  }

  // 4. Guaranteed Registration Date Extraction from entire text -> "આપ્યા તારીખ" (jc-val-date)
  const detectedRegDate = extractRegistrationDate(text);
  const dateField = template.fields.find(
    f =>
      (f.id === 'jc-val-date' ||
       f.label.includes('આપ્યા તારીખ') ||
       f.name.toLowerCase().includes('issue date') ||
       f.name.toLowerCase().includes('registration date')) &&
      f.type !== 'static-text' &&
      f.type !== 'divider'
  );

  if (dateField && detectedRegDate) {
    fieldValuesMap[dateField.id] = detectedRegDate;
    fieldConfidenceMap[dateField.id] = 1.0;

    // Also ensure pairs reflect the clean date (e.g. 12/4/2007)
    const datePair = pairs.find(p => p.matchedFieldId === dateField.id);
    if (datePair) {
      datePair.rawValue = detectedRegDate;
      datePair.confidence = 1.0;
      datePair.isConfident = true;
    } else {
      pairs.push({
        rawKey: 'Registration Date',
        rawValue: detectedRegDate,
        matchedFieldId: dateField.id,
        matchedFieldName: dateField.name,
        confidence: 1.0,
        isConfident: true
      });
    }
  }

  // 5. Guaranteed Head of Household Name Extraction -> "કુટુંબના વડાનું નામ" (jc-val-name)
  const detectedHeadName = extractHeadOfHouseholdName(text);
  if (detectedHeadName) {
    fieldValuesMap['jc-val-name'] = detectedHeadName;
    fieldConfidenceMap['jc-val-name'] = 1.0;

    const namePair = pairs.find(p => p.matchedFieldId === 'jc-val-name');
    if (namePair) {
      namePair.rawValue = detectedHeadName;
      namePair.confidence = 1.0;
      namePair.isConfident = true;
    } else {
      pairs.push({
        rawKey: 'Head of Household',
        rawValue: detectedHeadName,
        matchedFieldId: 'jc-val-name',
        matchedFieldName: 'Head of Family Name',
        confidence: 1.0,
        isConfident: true
      });
    }
  }

  // 6. Guaranteed Village Extraction:
  // User Rule: "Village name fill in કક્ષા, add same name in સરનામું and ગામ same as કક્ષા."
  const detectedVillage =
    extractVillageName(text) ||
    fieldValuesMap['jc-val-village'] ||
    fieldValuesMap['jc-val-category'] ||
    fieldValuesMap['jc-val-address'];

  if (detectedVillage) {
    fieldValuesMap['jc-val-category'] = detectedVillage;
    fieldValuesMap['jc-val-address'] = detectedVillage;
    fieldValuesMap['jc-val-village'] = detectedVillage;
    fieldConfidenceMap['jc-val-category'] = 1.0;
    fieldConfidenceMap['jc-val-address'] = 1.0;
    fieldConfidenceMap['jc-val-village'] = 1.0;

    // Update pairs
    const catPair = pairs.find(p => p.matchedFieldId === 'jc-val-category');
    if (catPair) catPair.rawValue = detectedVillage;
    const addrPair = pairs.find(p => p.matchedFieldId === 'jc-val-address');
    if (addrPair) addrPair.rawValue = detectedVillage;
    const vilPair = pairs.find(p => p.matchedFieldId === 'jc-val-village');
    if (vilPair) vilPair.rawValue = detectedVillage;
  }

  // 7. Guaranteed Gram Panchayat Extraction -> "ગ્રામ પંચાયત" (jc-val-panchayat)
  const detectedPanchayat = extractPanchayatName(text);
  if (detectedPanchayat) {
    fieldValuesMap['jc-val-panchayat'] = detectedPanchayat;
    fieldConfidenceMap['jc-val-panchayat'] = 1.0;

    const panPair = pairs.find(p => p.matchedFieldId === 'jc-val-panchayat');
    if (panPair) panPair.rawValue = detectedPanchayat;
  }

  // 8. Guaranteed Block Extraction -> "તાલુકો :" (jc-val-taluka)
  const detectedBlock = extractBlockName(text);
  if (detectedBlock) {
    fieldValuesMap['jc-val-taluka'] = detectedBlock;
    fieldConfidenceMap['jc-val-taluka'] = 1.0;

    const talPair = pairs.find(p => p.matchedFieldId === 'jc-val-taluka');
    if (talPair) talPair.rawValue = detectedBlock;
  }

  // 9. Guaranteed District Extraction -> "જીલ્લો" (jc-val-district)
  const detectedDistrict = extractDistrictName(text);
  if (detectedDistrict) {
    fieldValuesMap['jc-val-district'] = detectedDistrict;
    fieldConfidenceMap['jc-val-district'] = 1.0;

    const distPair = pairs.find(p => p.matchedFieldId === 'jc-val-district');
    if (distPair) distPair.rawValue = detectedDistrict;
  }

  // 10. Guaranteed Workforce Members Extraction -> Page 2 & Page 3 Family Members
  const workforceMembers = extractWorkforceMembers(text);
  if (workforceMembers.length > 0) {
    const WORKFORCE_MAPPINGS = [
      {
        names: ['jc-val-name', 'jc-p2-val-headname'],
        age: 'jc-p2-val-headage',
        gender: 'jc-p2-val-headgender'
      },
      {
        names: ['jc-p2-val-m1-name'],
        age: 'jc-p2-val-m1-age',
        gender: 'jc-p2-val-m1-gender'
      },
      {
        names: ['jc-p2-val-m2-name'],
        age: 'jc-p2-val-m2-age',
        gender: 'jc-p2-val-m2-gender'
      },
      {
        names: ['jc-p2-val-m3-name'],
        age: 'jc-p2-val-m3-age',
        gender: 'jc-p2-val-m3-gender'
      },
      {
        names: ['jc-p3-val-m4-name'],
        age: 'jc-p3-val-m4-age',
        gender: 'jc-p3-val-m4-gender'
      },
      {
        names: ['jc-p3-val-m5-name'],
        age: 'jc-p3-val-m5-age',
        gender: 'jc-p3-val-m5-gender'
      },
      {
        names: ['jc-p3-val-m6-name'],
        age: 'jc-p3-val-m6-age',
        gender: 'jc-p3-val-m6-gender'
      }
    ];

    workforceMembers.forEach((mem, idx) => {
      const targetMap = WORKFORCE_MAPPINGS[idx];
      if (targetMap) {
        targetMap.names.forEach(nameId => {
          fieldValuesMap[nameId] = mem.name;
          fieldConfidenceMap[nameId] = 1.0;
        });
        fieldValuesMap[targetMap.age] = mem.age;
        fieldConfidenceMap[targetMap.age] = 1.0;

        let genVal = mem.gender;
        const genLower = mem.gender.toLowerCase();
        if (genLower === 'male' || genLower === 'm') genVal = 'Male';
        else if (genLower === 'female' || genLower === 'f') genVal = 'Female';

        fieldValuesMap[targetMap.gender] = genVal;
        fieldConfidenceMap[targetMap.gender] = 1.0;

        // Add to active pairs for visibility
        pairs.push({
          rawKey: `Workforce Member ${idx + 1} Name`,
          rawValue: mem.name,
          matchedFieldId: targetMap.names[0],
          matchedFieldName: `Member ${idx + 1} Name`,
          confidence: 1.0,
          isConfident: true
        });
      }
    });
  }

  return {
    rawText: text,
    pairs,
    unmatchedKeys,
    extractedImages: [],
    fieldValuesMap
  };
}
