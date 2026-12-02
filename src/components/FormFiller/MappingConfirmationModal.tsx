import React, { useState } from 'react';
import { FormTemplate, ParsedKeyValuePair, TemplateField } from '../../types';
import { AlertCircle, Check, ArrowRight, Bookmark, X } from 'lucide-react';

interface MappingConfirmationModalProps {
  pairs: ParsedKeyValuePair[];
  template: FormTemplate;
  onApplyMapping: (resolvedValues: Record<string, string>, newAliasesToRemember: { fieldId: string; rawKey: string }[]) => void;
  onClose: () => void;
}

export const MappingConfirmationModal: React.FC<MappingConfirmationModalProps> = ({
  pairs,
  template,
  onApplyMapping,
  onClose
}) => {
  // Current mapping selections: row index -> selected fieldId (or empty string for ignore)
  const [selections, setSelections] = useState<Record<number, string>>(() => {
    const init: Record<number, string> = {};
    pairs.forEach((p, idx) => {
      init[idx] = p.matchedFieldId || '';
    });
    return init;
  });

  // Checkbox for remembering mappings
  const [rememberMap, setRememberMap] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    pairs.forEach((_, idx) => {
      init[idx] = true; // default true
    });
    return init;
  });

  const availableFields = template.fields.filter(
    f => f.type === 'text' || f.type === 'image'
  );

  const handleApply = () => {
    const resolvedValues: Record<string, string> = {};
    const newAliasesToRemember: { fieldId: string; rawKey: string }[] = [];

    pairs.forEach((p, idx) => {
      const fieldId = selections[idx];
      if (fieldId) {
        resolvedValues[fieldId] = p.rawValue;
        if (rememberMap[idx]) {
          newAliasesToRemember.push({ fieldId, rawKey: p.rawKey });
        }
      }
    });

    onApplyMapping(resolvedValues, newAliasesToRemember);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Review & Confirm Field Mapping
              </h2>
              <p className="text-[11px] text-slate-500">
                Confirm extracted clipboard values or manually assign unmatched keys
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice */}
        <div className="px-5 py-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-center space-x-2">
          <Bookmark className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            The system detected the following keys from your clipboard. Check any uncertain matches before applying to the form.
          </span>
        </div>

        {/* Mapping Table */}
        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-700 font-semibold">
                <tr>
                  <th className="p-3">Extracted Clipboard Key</th>
                  <th className="p-3">Detected Value</th>
                  <th className="p-3">Target Form Field</th>
                  <th className="p-3 text-center">Remember Alias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pairs.map((p, idx) => {
                  const currentSelectedFieldId = selections[idx];
                  const confidence = p.confidence;
                  const isHighConfidence = p.isConfident;

                  return (
                    <tr key={`pair-row-${idx}-${p.rawKey}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">
                        <div className="flex items-center space-x-1.5">
                          <span>{p.rawKey}</span>
                          {confidence > 0 && (
                            <span 
                              className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                                isHighConfidence 
                                  ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {(confidence * 100).toFixed(0)}%
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-3 font-mono text-slate-600 dark:text-slate-400 max-w-[160px] truncate" title={p.rawValue}>
                        {p.rawValue}
                      </td>

                      <td className="p-3">
                        <select
                          value={currentSelectedFieldId || ''}
                          onChange={(e) => {
                            setSelections(prev => ({
                              ...prev,
                              [idx]: e.target.value
                            }));
                          }}
                          className={`w-full px-2.5 py-1 rounded text-xs border focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                            currentSelectedFieldId
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 font-medium'
                          }`}
                        >
                          <option value="">-- Ignore (Do not place) --</option>
                          {availableFields.map(f => (
                            <option key={`opt-${f.id}`} value={f.id}>
                              {f.name} ({f.type})
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={rememberMap[idx] || false}
                          disabled={!currentSelectedFieldId}
                          onChange={(e) => {
                            setRememberMap(prev => ({
                              ...prev,
                              [idx]: e.target.checked
                            }));
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                          title="Save this synonym to auto-match automatically next time"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            {Object.values(selections).filter(Boolean).length} of {pairs.length} values mapped to fields
          </span>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="confirm-mapping-apply-btn"
              onClick={handleApply}
              className="flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg shadow-md transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Mapped Values to Form</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
