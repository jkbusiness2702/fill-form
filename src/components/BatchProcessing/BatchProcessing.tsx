import React, { useState } from 'react';
import { FormTemplate, FilledFormRecord, BatchRecordItem } from '../../types';
import { parsePastedContent } from '../../utils/smartMatcher';
import { generateFormPdf, generateBatchPdf } from '../../utils/pdfGenerator';
import { SAMPLE_PORTRAIT_DATA_URL, SAMPLE_PORTRAIT_2_DATA_URL } from '../../utils/sampleData';
import { 
  Layers, 
  Upload, 
  Download, 
  CheckCircle2, 
  FileText, 
  Sparkles, 
  ArrowRight,
  AlertCircle,
  Play
} from 'lucide-react';

interface BatchProcessingProps {
  template: FormTemplate;
  onSaveRecord: (record: FilledFormRecord) => void;
}

const SAMPLE_BATCH_INPUT = `Record 1:
Name: Amit Shah
Father Name: Rajesh Shah
Date of Birth: 12/04/1990
Address: Ahmedabad, Gujarat
Mobile: 9876543210
ID Number: ABC1234567

---
Record 2:
Name: Rahul Patel
Father Name: Kiritbhai Patel
Date of Birth: 22/08/1992
Address: Surat, Gujarat
Mobile: 9123456780
ID Number: XYZ9876543

---
Record 3:
Name: Priya Sharma
Mother Name: Sunita Sharma
Date of Birth: 05/11/1995
Address: Bengaluru, Karnataka
Mobile: 9845012345
ID Number: BLR5544321`;

export const BatchProcessing: React.FC<BatchProcessingProps> = ({
  template,
  onSaveRecord
}) => {
  const [inputText, setInputText] = useState<string>(SAMPLE_BATCH_INPUT);
  const [batchItems, setBatchItems] = useState<BatchRecordItem[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [generatedPdfBlob, setGeneratedPdfBlob] = useState<Blob | null>(null);

  // Parse batch blocks
  const handleParseBatch = () => {
    if (!inputText.trim()) return;

    // Split records by separator: '---', '===', or 'Record N:'
    const rawBlocks = inputText
      .split(/(?:---+|===+|\n(?=Record\s+\d+:?))/i)
      .map(b => b.trim())
      .filter(Boolean);

    const items: BatchRecordItem[] = [];

    rawBlocks.forEach((block, idx) => {
      const parsed = parsePastedContent(block, template);
      const values: Record<string, string> = { ...parsed.fieldValuesMap };

      // Sample image for batch test (alternates specimen photos)
      const sampleImg = idx % 2 === 0 ? SAMPLE_PORTRAIT_DATA_URL : SAMPLE_PORTRAIT_2_DATA_URL;

      items.push({
        id: 'batch-' + idx,
        data: values,
        imageDataUrl: sampleImg,
        status: 'pending'
      });
    });

    setBatchItems(items);
  };

  // Generate Combined PDF
  const handleGenerateCombinedPdf = async () => {
    if (batchItems.length === 0) return;
    setIsProcessing(true);
    setProgressPercent(10);

    const photoField = template.fields.find(f => f.type === 'image');

    const filledRecords: FilledFormRecord[] = batchItems.map((item, idx) => {
      const nameVal = String(Object.values(item.data)[0] || `Record_${idx + 1}`);
      return {
        id: 'rec-batch-' + idx + '-' + Date.now(),
        templateId: template.id,
        templateName: template.name,
        title: `${nameVal} - ${template.name}`,
        values: item.data,
        images: photoField && item.imageDataUrl ? {
          [photoField.id]: {
            dataUrl: item.imageDataUrl,
            zoom: 1.0,
            panX: 0,
            panY: 0,
            fitMode: 'crop'
          }
        } : {},
        createdAt: new Date().toISOString(),
        status: 'completed'
      };
    });

    setProgressPercent(50);

    try {
      const doc = await generateBatchPdf(template, filledRecords);
      setProgressPercent(90);

      const filename = `Batch_${template.name.replace(/\s+/g, '_')}_${batchItems.length}_Records.pdf`;
      doc.save(filename);

      // Save each to local history as well
      filledRecords.forEach(r => onSaveRecord(r));

      setProgressPercent(100);
      setTimeout(() => {
        setIsProcessing(false);
        setProgressPercent(0);
      }, 1000);
    } catch (e) {
      console.error('Batch generation failed', e);
      setIsProcessing(false);
    }
  };

  // Generate Individual PDFs
  const handleDownloadIndividualPdfs = async () => {
    if (batchItems.length === 0) return;
    setIsProcessing(true);

    const photoField = template.fields.find(f => f.type === 'image');

    for (let i = 0; i < batchItems.length; i++) {
      const item = batchItems[i];
      const nameVal = String(Object.values(item.data)[0] || `Record_${i + 1}`);
      const rec: FilledFormRecord = {
        id: 'rec-batch-' + i,
        templateId: template.id,
        templateName: template.name,
        title: `${nameVal} - ${template.name}`,
        values: item.data,
        images: photoField && item.imageDataUrl ? {
          [photoField.id]: {
            dataUrl: item.imageDataUrl,
            zoom: 1.0,
            panX: 0,
            panY: 0,
            fitMode: 'crop'
          }
        } : {},
        createdAt: new Date().toISOString(),
        status: 'completed'
      };

      const doc = await generateFormPdf(template, rec);
      doc.save(`Form_${nameVal.replace(/\s+/g, '_')}.pdf`);
      onSaveRecord(rec);
      setProgressPercent(Math.round(((i + 1) / batchItems.length) * 100));
    }

    setIsProcessing(false);
    setProgressPercent(0);
  };

  const textFields = template.fields.filter(f => f.type === 'text');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <Layers className="w-5 h-5 text-blue-500" />
            <span>Batch Form Processing Engine</span>
          </h1>
          <p className="text-xs text-slate-500">
            Generate multiple completed forms from bulk clipboard text, records list, or CSV
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <span className="text-slate-400">Target Template:</span>
          <span className="font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">
            {template.name} ({template.pageSize})
          </span>
        </div>
      </div>

      {/* Input Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 1 Col: Input Box */}
        <div className="lg:col-span-1 space-y-3">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
                Bulk Records Input
              </span>
              <button
                onClick={() => setInputText(SAMPLE_BATCH_INPUT)}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                Load Sample Batch
              </button>
            </div>

            <p className="text-[11px] text-slate-500">
              Separate records using <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-blue-600">---</code> or <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono text-blue-600">Record N:</code>
            </p>

            <textarea
              rows={12}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Paste multiple records here..."
            />

            <button
              id="batch-parse-btn"
              onClick={handleParseBatch}
              className="w-full flex items-center justify-center space-x-1.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Parse & Detect Records</span>
            </button>
          </div>
        </div>

        {/* Right 2 Cols: Parsed Records Table & Generation */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Parsed Records Table ({batchItems.length} records)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Review values matched to "{template.name}" fields
                </p>
              </div>

              {batchItems.length > 0 && (
                <div className="flex items-center space-x-2">
                  <button
                    id="batch-generate-individual-btn"
                    onClick={handleDownloadIndividualPdfs}
                    disabled={isProcessing}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Individual PDFs</span>
                  </button>
                  <button
                    id="batch-generate-combined-btn"
                    onClick={handleGenerateCombinedPdf}
                    disabled={isProcessing}
                    className="flex items-center space-x-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Combined Multi-Page PDF</span>
                  </button>
                </div>
              )}
            </div>

            {/* Progress Bar if processing */}
            {isProcessing && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-blue-600 dark:text-blue-400 font-semibold">
                  <span>Generating Batch PDFs...</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-600 h-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Table */}
            {batchItems.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No records parsed yet
                </div>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                  Click "Load Sample Batch" on the left and click "Parse & Detect Records" to start.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[400px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-700 font-semibold sticky top-0">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">Photo</th>
                      {textFields.slice(0, 5).map(f => (
                        <th key={f.id} className="p-2.5 truncate max-w-[120px]" title={f.name}>
                          {f.name}
                        </th>
                      ))}
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {batchItems.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="p-2.5 font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="p-2.5">
                          {item.imageDataUrl ? (
                            <img
                              src={item.imageDataUrl}
                              alt="Specimen"
                              className="w-7 h-8 object-cover rounded border border-slate-300"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        {textFields.slice(0, 5).map(f => (
                          <td key={f.id} className="p-2.5 text-slate-800 dark:text-slate-200 max-w-[140px] truncate" title={item.data[f.id]}>
                            {item.data[f.id] || <span className="text-slate-300 dark:text-slate-600">—</span>}
                          </td>
                        ))}
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
                            Ready
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
