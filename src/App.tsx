import React, { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { Provider } from 'react-redux';
import { store, initializeCloudSync } from './store';
import { useFormAutoFiller } from './hooks/useFormAutoFiller';
import { Navbar, ActiveTab } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { TemplateList } from './components/TemplateList';
import { TemplateEditor } from './components/TemplateEditor/TemplateEditor';
import { FormFiller } from './components/FormFiller/FormFiller';
import { PreviewExport } from './components/PreviewExport/PreviewExport';
import { BatchProcessing } from './components/BatchProcessing/BatchProcessing';
import { SettingsModal } from './components/SettingsModal/SettingsModal';
import { PrintableForm } from './components/PrintableForm/PrintableForm';
import { PrintModal } from './components/PrintModal/PrintModal';
import { SAMPLE_TEXT_RECORDS, SAMPLE_PORTRAIT_DATA_URL } from './utils/sampleData';
import { 
  triggerNativePrint, 
  buildPrintableHtmlBlobUrl, 
  openBlobUrlInNewTab,
  preloadTemplateAssets
} from './utils/printHelper';
import { FilledFormRecord, FormTemplate } from './types';

function MainApp() {
  const {
    templates,
    currentTemplate,
    selectedTemplateId,
    activeTab,
    records,
    currentRecord,
    settings,
    customAliasesMap,
    auditLogs,
    showSettingsModal,
    navigateTo,
    selectTemplate,
    saveTemplate,
    createNewTemplate,
    removeTemplate,
    cloneTemplate,
    saveRecord,
    removeRecord,
    exportPdf,
    printForm,
    rememberAliases,
    changeDefaultUnit,
    updateAppSettings,
    toggleSettingsModal,
    clearLogs,
    deleteAlias,
    selectRecord
  } = useFormAutoFiller();

  // Initialize and load synchronized cloud data on startup
  useEffect(() => {
    initializeCloudSync();
  }, []);

  // Preload template assets (cover photos, emblems, seals) so printing renders all images immediately
  useEffect(() => {
    if (currentTemplate) {
      preloadTemplateAssets(currentTemplate);
    }
  }, [currentTemplate]);

  // Temporary sample payload passed to FormFiller if requested from dashboard
  const [initialFillerText, setInitialFillerText] = useState<string>('');
  const [initialFillerImage, setInitialFillerImage] = useState<string>('');

  // Track live record being filled in FormFiller to ensure immediate print fidelity
  const [liveFillerRecord, setLiveFillerRecord] = useState<FilledFormRecord | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printModalRecord, setPrintModalRecord] = useState<FilledFormRecord | null>(null);
  const [nativePrintStatus, setNativePrintStatus] = useState<'idle' | 'opened' | 'blocked'>('idle');

  // Active record to print (use printModalRecord only while modal is open; otherwise always live/current)
  const activePrintRecord: FilledFormRecord = (isPrintModalOpen && printModalRecord)
    ? printModalRecord
    : (activeTab === 'filler' && liveFillerRecord)
    ? liveFillerRecord
    : (currentRecord || {
        id: 'rec-default',
        templateId: currentTemplate.id,
        templateName: currentTemplate.name,
        title: currentTemplate.name,
        values: {},
        images: {},
        createdAt: new Date().toISOString(),
        status: 'completed'
      });

  const handleLoadSampleToFiller = (sampleText: string, sampleImage?: string, templateId?: string) => {
    if (templateId) {
      selectTemplate(templateId);
    }
    setInitialFillerText(sampleText);
    setInitialFillerImage(sampleImage || '');
    navigateTo('filler');
  };

  const handleTriggerGlobalPaste = () => {
    navigateTo('filler');
    // Focus quick paste box if on filler
    setTimeout(() => {
      document.getElementById('filler-quick-paste-box')?.focus();
    }, 100);
  };

  const handlePrint = (template: FormTemplate, record: FilledFormRecord) => {
    // Synchronously flush PrintableForm DOM & open modal while keeping the user click gesture alive
    flushSync(() => {
      setLiveFillerRecord(record);
      setPrintModalRecord(record);
      setIsPrintModalOpen(true);
    });

    // Attempt synchronous browser native print and check if beforeprint actually fired
    const opened = triggerNativePrint(template);
    if (opened) {
      setNativePrintStatus('opened');
    } else {
      // Sandboxed iframe blocked window.print(): open dedicated unsandboxed print tab immediately
      setNativePrintStatus('blocked');
      const printableUrl = buildPrintableHtmlBlobUrl(template, record);
      if (printableUrl) {
        openBlobUrlInNewTab(printableUrl);
        setTimeout(() => URL.revokeObjectURL(printableUrl), 60000);
      }
    }
  };

  const handleQuickPrint = () => {
    const latestRecord: FilledFormRecord = (activeTab === 'filler' && liveFillerRecord)
      ? liveFillerRecord
      : (currentRecord || activePrintRecord);
    handlePrint(currentTemplate, latestRecord);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col antialiased">
      {/* Universal Desktop Navigation Bar */}
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab: ActiveTab) => {
          if (tab === 'settings') {
            toggleSettingsModal(true);
          } else {
            navigateTo(tab);
          }
        }}
        templates={templates}
        selectedTemplateId={selectedTemplateId}
        onSelectTemplateId={selectTemplate}
        onTriggerGlobalPaste={handleTriggerGlobalPaste}
        onQuickPrint={handleQuickPrint}
      />

      {/* Main Viewport */}
      <main className="flex-1 overflow-hidden relative">
        {activeTab === 'dashboard' && (
          <div className="h-[calc(100vh-80px)] overflow-y-auto">
            <Dashboard
              templates={templates}
              records={records}
              onSelectTemplate={(id) => {
                selectTemplate(id);
                navigateTo('filler');
              }}
              onNavigate={(tab) => {
                if (tab === 'settings') toggleSettingsModal(true);
                else navigateTo(tab);
              }}
              onLoadSampleToFiller={handleLoadSampleToFiller}
              onViewRecord={(rec) => {
                selectRecord(rec);
                if (rec.templateId) selectTemplate(rec.templateId);
                navigateTo('preview');
              }}
              onDeleteRecord={removeRecord}
              onTriggerGlobalPaste={handleTriggerGlobalPaste}
            />
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="h-[calc(100vh-80px)] overflow-y-auto">
            <TemplateList
              templates={templates}
              onSelectTemplate={(id) => selectTemplate(id)}
              onCreateTemplate={createNewTemplate}
              onDuplicateTemplate={cloneTemplate}
              onDeleteTemplate={removeTemplate}
              onNavigate={(tab) => navigateTo(tab)}
              onImportTemplateJson={(jsonStr) => {
                try {
                  const parsed = JSON.parse(jsonStr);
                  if (parsed.name && Array.isArray(parsed.fields)) {
                    createNewTemplate(parsed);
                  } else {
                    console.warn('Invalid template JSON format');
                  }
                } catch (e) {
                  console.warn('Failed to parse JSON file', e);
                }
              }}
            />
          </div>
        )}

        {activeTab === 'editor' && (
          <TemplateEditor
            key={currentTemplate.id}
            template={currentTemplate}
            unit={settings.defaultUnit}
            onUnitChange={changeDefaultUnit}
            onSaveTemplate={saveTemplate}
            onNavigateToFiller={() => navigateTo('filler')}
          />
        )}

        {activeTab === 'filler' && (
          <FormFiller
            key={`${currentTemplate.id}-${currentTemplate.updatedAt || ''}-${initialFillerText ? 'loaded' : ''}`}
            template={currentTemplate}
            customAliasesMap={customAliasesMap}
            initialTextData={initialFillerText}
            initialImageData={initialFillerImage}
            onSaveRecord={(rec) => {
              saveRecord(rec);
              selectRecord(rec);
            }}
            onRememberAliases={rememberAliases}
            onExportPdf={exportPdf}
            onPrintForm={handlePrint}
            onRecordChange={setLiveFillerRecord}
            onNavigateToPreview={(rec) => {
              saveRecord(rec);
              selectRecord(rec);
              navigateTo('preview');
            }}
          />
        )}

        {activeTab === 'preview' && currentRecord && (
          <PreviewExport
            template={currentTemplate}
            record={currentRecord}
            recordsHistory={records}
            onSelectRecord={(rec) => {
              selectRecord(rec);
              if (rec.templateId) selectTemplate(rec.templateId);
            }}
            onNavigateBack={() => navigateTo('filler')}
            onPrint={handlePrint}
          />
        )}

        {activeTab === 'preview' && !currentRecord && (
          <div className="h-[calc(100vh-80px)] flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="text-slate-400 text-sm">No completed forms found in history.</div>
            <button
              onClick={() => handleLoadSampleToFiller(SAMPLE_TEXT_RECORDS[0].text, SAMPLE_PORTRAIT_DATA_URL)}
              className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg shadow-sm"
            >
              Fill A Form Now
            </button>
          </div>
        )}

        {activeTab === 'batch' && (
          <div className="h-[calc(100vh-80px)] overflow-y-auto">
            <BatchProcessing
              template={currentTemplate}
              onSaveRecord={saveRecord}
            />
          </div>
        )}
      </main>

      {/* Global Settings & Verification Diagnostics Modal */}
      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          auditLogs={auditLogs}
          customAliasesMap={customAliasesMap}
          onUpdateSettings={updateAppSettings}
          onClearLogs={clearLogs}
          onRemoveAlias={deleteAlias}
          onClose={() => toggleSettingsModal(false)}
        />
      )}

      {/* Dedicated In-App Print Dialog & Preview Modal */}
      <PrintModal
        isOpen={isPrintModalOpen}
        onClose={() => {
          setIsPrintModalOpen(false);
          setPrintModalRecord(null);
          setNativePrintStatus('idle');
        }}
        template={currentTemplate}
        record={printModalRecord || activePrintRecord}
        initialPrintStatus={nativePrintStatus}
      />

      {/* Universal High-Fidelity Printable Form for Browser @media print */}
      <PrintableForm
        template={currentTemplate}
        record={activePrintRecord}
      />
    </div>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <MainApp />
    </Provider>
  );
}
