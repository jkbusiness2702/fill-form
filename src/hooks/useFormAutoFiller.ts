import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../store';
import { 
  setTemplates, 
  addTemplate, 
  updateTemplate, 
  deleteTemplate, 
  duplicateTemplate, 
  setSelectedTemplateId, 
  setActiveTab, 
  ActiveTab 
} from '../store/templatesSlice';
import { 
  addRecord, 
  deleteRecord, 
  setActiveRecordId 
} from '../store/recordsSlice';
import { 
  updateSettings, 
  setDefaultUnit, 
  addAuditLog, 
  clearAuditLogs, 
  addAliases, 
  removeAlias, 
  setShowSettingsModal 
} from '../store/settingsSlice';
import { FormTemplate, FilledFormRecord, PhysicalUnit, AppSettings } from '../types';
import { generateFormPdf, triggerBrowserPrint } from '../utils/pdfGenerator';

export function useFormAutoFiller() {
  const dispatch = useAppDispatch();
  const templates = useAppSelector(state => state.templates.items);
  const selectedTemplateId = useAppSelector(state => state.templates.selectedTemplateId);
  const activeTab = useAppSelector(state => state.templates.activeTab);

  const records = useAppSelector(state => state.records.items);
  const activeRecordId = useAppSelector(state => state.records.activeRecordId);

  const settings = useAppSelector(state => state.settings.settings);
  const customAliasesMap = useAppSelector(state => state.settings.customAliasesMap);
  const auditLogs = useAppSelector(state => state.settings.auditLogs);
  const showSettingsModal = useAppSelector(state => state.settings.showSettingsModal);

  const currentTemplate = templates.find(t => t.id === selectedTemplateId) || templates[0];
  const currentRecord = records.find(r => r.id === activeRecordId) || records[0] || null;

  const navigateTo = useCallback((tab: ActiveTab) => {
    dispatch(setActiveTab(tab));
  }, [dispatch]);

  const selectTemplate = useCallback((id: string) => {
    dispatch(setSelectedTemplateId(id));
  }, [dispatch]);

  const saveTemplate = useCallback((updated: FormTemplate) => {
    dispatch(updateTemplate(updated));
    dispatch(addAuditLog({
      action: 'UPDATE_TEMPLATE',
      details: `Saved changes to template "${updated.name}" (${updated.fields.length} fields)`,
      templateId: updated.id
    }));
  }, [dispatch]);

  const createNewTemplate = useCallback((partial: Partial<FormTemplate>) => {
    const id = 'tpl-' + Date.now().toString(36);
    const newTpl: FormTemplate = {
      id,
      name: partial.name || 'New Custom Form',
      description: partial.description || 'Custom user-defined form template',
      category: partial.category || 'Custom',
      pageSize: partial.pageSize || 'A4',
      orientation: partial.orientation || 'portrait',
      widthMm: partial.widthMm || 210,
      heightMm: partial.heightMm || 297,
      backgroundColor: partial.backgroundColor || '#ffffff',
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fields: partial.fields || []
    };
    dispatch(addTemplate(newTpl));
    dispatch(addAuditLog({
      action: 'CREATE_TEMPLATE',
      details: `Created new template "${newTpl.name}"`,
      templateId: newTpl.id
    }));
    return newTpl;
  }, [dispatch]);

  const removeTemplate = useCallback((id: string) => {
    const tpl = templates.find(t => t.id === id);
    dispatch(deleteTemplate(id));
    dispatch(addAuditLog({
      action: 'DELETE_TEMPLATE',
      details: `Deleted template "${tpl?.name || id}"`,
      templateId: id
    }));
  }, [dispatch, templates]);

  const cloneTemplate = useCallback((id: string) => {
    dispatch(duplicateTemplate(id));
    dispatch(addAuditLog({
      action: 'DUPLICATE_TEMPLATE',
      details: `Duplicated template`,
      templateId: id
    }));
  }, [dispatch]);

  const saveRecord = useCallback((rec: FilledFormRecord) => {
    dispatch(addRecord(rec));
    dispatch(addAuditLog({
      action: 'SAVE_RECORD',
      details: `Saved completed form record "${rec.title}"`,
      templateId: rec.templateId
    }));
  }, [dispatch]);

  const removeRecord = useCallback((id: string) => {
    dispatch(deleteRecord(id));
    dispatch(addAuditLog({
      action: 'DELETE_RECORD',
      details: `Deleted form record ID ${id}`
    }));
  }, [dispatch]);

  const exportPdf = useCallback(async (template: FormTemplate, record: FilledFormRecord) => {
    dispatch(addAuditLog({
      action: 'EXPORT_PDF',
      details: `Exported PDF for "${record.title}" on "${template.name}"`,
      templateId: template.id
    }));
    const doc = await generateFormPdf(template, record, { 
      dpi: settings.defaultDpi,
      includeTemplateBackground: true,
      includeStaticLabels: true
    });
    const filename = `${record.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    doc.save(filename);
  }, [dispatch, settings.defaultDpi]);

  const printForm = useCallback((template: FormTemplate, record: FilledFormRecord) => {
    dispatch(addAuditLog({
      action: 'PRINT_FORM',
      details: `Printed form "${record.title}"`,
      templateId: template.id
    }));
    triggerBrowserPrint(template, record);
  }, [dispatch]);

  const rememberAliases = useCallback((items: { fieldId: string; rawKey: string }[]) => {
    dispatch(addAliases(items));
    dispatch(addAuditLog({
      action: 'REMEMBER_ALIASES',
      details: `Remembered ${items.length} new key aliases: ${items.map(i => i.rawKey).join(', ')}`
    }));
  }, [dispatch]);

  const changeDefaultUnit = useCallback((unit: PhysicalUnit) => {
    dispatch(setDefaultUnit(unit));
  }, [dispatch]);

  const updateAppSettings = useCallback((newSettings: AppSettings) => {
    dispatch(updateSettings(newSettings));
  }, [dispatch]);

  const toggleSettingsModal = useCallback((open: boolean) => {
    dispatch(setShowSettingsModal(open));
  }, [dispatch]);

  return {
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
    clearLogs: () => dispatch(clearAuditLogs()),
    deleteAlias: (fieldId: string, alias: string) => dispatch(removeAlias({ fieldId, alias })),
    selectRecord: (r: FilledFormRecord) => dispatch(setActiveRecordId(r.id))
  };
}
