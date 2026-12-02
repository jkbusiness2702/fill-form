export type PhysicalUnit = 'mm' | 'cm' | 'in' | 'pt' | 'px';

export type PageSize = 'A4' | 'Letter' | 'Legal' | 'ID-1' | 'Custom';

export type PageOrientation = 'portrait' | 'landscape';

export type FieldType = 'text' | 'image' | 'static-text' | 'divider' | 'static-image';

export type TextAlignment = 'left' | 'center' | 'right';

export type ImageFitMode = 'crop' | 'fit' | 'fill';

export interface BaseField {
  id: string;
  name: string;
  label: string;
  type: FieldType;
  x: number; // in mm
  y: number; // in mm
  width: number; // in mm
  height: number; // in mm
  pageNumber?: number; // 1-indexed page number (default: 1)
  required?: boolean;
  rotation?: number; // 0-360 degrees
}

export interface TextField extends BaseField {
  type: 'text';
  fontFamily: string;
  fontSizePt: number;
  fontWeight: 'normal' | 'bold' | '600';
  fontColor: string;
  textAlign: TextAlignment;
  wrapText: boolean;
  maxChars?: number;
  aliases: string[]; // e.g. ["Name", "Full Name", "Applicant Name", "Candidate"]
  defaultValue?: string;
  placeholder?: string;
  borderStyle: 'none' | 'bottom-line' | 'box' | 'dotted-box' | 'segmented-boxes';
  prefix?: string;
  suffix?: string;
  transform?: 'none' | 'uppercase' | 'capitalize' | 'lowercase';
  boxGroups?: number[]; // Segmented box groups e.g. [11, 4]
  boxGapMm?: number; // Gap between box groups in mm
}

export interface ImageField extends BaseField {
  type: 'image';
  fitMode?: ImageFitMode;
  alignment?: 'center' | 'top' | 'bottom';
  aliases: string[]; // e.g. ["Photo", "Photograph", "Picture", "Applicant Photo", "Image"]
  placeholderText?: string;
  borderStyle?: 'solid' | 'dashed' | 'none';
  borderColor?: string;
  borderWidthMm?: number;
  exactDimensionsLabel?: string; // e.g. "35mm × 45mm"
  maintainAspectRatio?: boolean;
}

export interface StaticField extends BaseField {
  type: 'static-text' | 'divider' | 'static-image';
  content?: string;
  imageUrl?: string;
  fitMode?: 'contain' | 'cover' | 'fill';
  backgroundColor?: string;
  borderRadiusMm?: number;
  border?: string;
  fontFamily?: string;
  fontSizePt?: number;
  fontWeight?: 'normal' | 'bold' | '600';
  fontColor?: string;
  textAlign?: TextAlignment;
  dividerThicknessMm?: number;
  dividerColor?: string;
}

export type TemplateField = TextField | ImageField | StaticField;

export interface FormTemplate {
  id: string;
  name: string;
  category: 'Government & ID' | 'Employment' | 'Education' | 'Banking & KYC' | 'Custom';
  description: string;
  pageSize: PageSize;
  orientation: PageOrientation;
  widthMm: number;
  heightMm: number;
  backgroundColor: string;
  backgroundImageUrl?: string; // Scanned template background (data URL or relative)
  pageBackgrounds?: Record<number, string>; // Per-page background images (e.g. { 1: '...', 2: '...' })
  pageRotations?: Record<number, number>; // Per-page rotation angles (e.g. { 1: 90, 2: 180 })
  pageLayout?: 'full' | 'half-page-bottom' | 'half-page-top';
  pageCount?: number; // Total number of pages in the template (default 1)
  fields: TemplateField[];
  createdAt: string;
  updatedAt: string;
  isBuiltIn?: boolean;
}

export interface ImageCropData {
  dataUrl: string;
  zoom: number; // 1 to 3
  panX: number; // -100 to 100 percentage
  panY: number; // -100 to 100 percentage
  fitMode: ImageFitMode;
  rotation?: number; // 0, 90, 180, 270
}

export interface FilledFormRecord {
  id: string;
  templateId: string;
  templateName: string;
  title: string;
  values: Record<string, string>; // fieldId -> text value
  images: Record<string, ImageCropData>; // fieldId -> image crop data
  createdAt: string;
  status: 'draft' | 'completed';
}

export interface ParsedKeyValuePair {
  rawKey: string;
  rawValue: string;
  matchedFieldId?: string;
  matchedFieldName?: string;
  confidence: number; // 0 to 1
  isConfident: boolean;
}

export interface SmartParseResult {
  rawText: string;
  pairs: ParsedKeyValuePair[];
  unmatchedKeys: string[];
  extractedImages: string[]; // Base64 or Blob URLs
  fieldValuesMap: Record<string, string>; // fieldId -> value
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  level?: 'info' | 'success' | 'warning' | 'error';
  templateId?: string;
}

export interface TestResultItem {
  name: string;
  category: string;
  passed: boolean;
  message: string;
  durationMs: number;
}

export interface TestSuiteResult {
  passed: number;
  failed: number;
  durationMs: number;
  results: TestResultItem[];
}

export interface AppSettings {
  defaultUnit: PhysicalUnit;
  defaultDpi: number;
  autoDetectClipboardOnFocus: boolean;
  rememberAliases: boolean;
  enableAuditLogging: boolean;
  snapToGrid: boolean;
  gridSizeMm: number;
  printPageMarginMm: number;
  pdfCompress: boolean;
}

export interface BatchRecordItem {
  id: string;
  data: Record<string, string>;
  imageName?: string;
  imageDataUrl?: string;
  status: 'pending' | 'success' | 'error';
  errorMessage?: string;
}
