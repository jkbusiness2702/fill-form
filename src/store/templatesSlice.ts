import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { FormTemplate } from '../types';
import { loadTemplates, saveTemplates } from '../utils/storage';
import { DEFAULT_TEMPLATES } from '../utils/sampleData';

export type ActiveTab = 'dashboard' | 'templates' | 'editor' | 'filler' | 'preview' | 'batch' | 'settings';

interface TemplatesState {
  items: FormTemplate[];
  selectedTemplateId: string;
  activeTab: ActiveTab;
}

const loaded = loadTemplates();
const initialTemplates = (loaded.length > 0 ? loaded : DEFAULT_TEMPLATES).map(t => {
  if (t.id === 'tpl-gujarat-job-card') {
    return {
      ...DEFAULT_TEMPLATES[0],
      backgroundColor: '#ffe942'
    };
  }
  return t;
});
saveTemplates(initialTemplates);

const initialState: TemplatesState = {
  items: initialTemplates,
  selectedTemplateId: initialTemplates[0]?.id || DEFAULT_TEMPLATES[0].id,
  activeTab: 'dashboard'
};

export const templatesSlice = createSlice({
  name: 'templates',
  initialState,
  reducers: {
    setTemplates: (state, action: PayloadAction<FormTemplate[]>) => {
      state.items = action.payload;
      saveTemplates(state.items);
    },
    addTemplate: (state, action: PayloadAction<FormTemplate>) => {
      state.items.push(action.payload);
      state.selectedTemplateId = action.payload.id;
      saveTemplates(state.items);
    },
    updateTemplate: (state, action: PayloadAction<FormTemplate>) => {
      const idx = state.items.findIndex(t => t.id === action.payload.id);
      if (idx !== -1) {
        state.items[idx] = action.payload;
        saveTemplates(state.items);
      }
    },
    deleteTemplate: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(t => t.id !== action.payload);
      if (state.selectedTemplateId === action.payload && state.items.length > 0) {
        state.selectedTemplateId = state.items[0].id;
      }
      saveTemplates(state.items);
    },
    duplicateTemplate: (state, action: PayloadAction<string>) => {
      const src = state.items.find(t => t.id === action.payload);
      if (src) {
        const copy: FormTemplate = {
          ...src,
          id: 'tpl-' + Date.now().toString(36),
          name: `${src.name} (Copy)`,
          isBuiltIn: false,
          updatedAt: new Date().toISOString()
        };
        state.items.push(copy);
        state.selectedTemplateId = copy.id;
        saveTemplates(state.items);
      }
    },
    setSelectedTemplateId: (state, action: PayloadAction<string>) => {
      state.selectedTemplateId = action.payload;
    },
    setActiveTab: (state, action: PayloadAction<ActiveTab>) => {
      state.activeTab = action.payload;
    }
  }
});


export const {
  setTemplates,
  addTemplate,
  updateTemplate,
  deleteTemplate,
  duplicateTemplate,
  setSelectedTemplateId,
  setActiveTab
} = templatesSlice.actions;

export default templatesSlice.reducer;
