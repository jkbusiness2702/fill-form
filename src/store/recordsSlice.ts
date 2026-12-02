import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { FilledFormRecord } from '../types';
import { loadRecords, saveRecords } from '../utils/storage';
import { SAMPLE_FILLED_RECORDS } from '../utils/sampleData';

interface RecordsState {
  items: FilledFormRecord[];
  activeRecordId: string | null;
}

const loadedRecords = loadRecords();
const initialRecords = (loadedRecords.length > 0 ? loadedRecords : SAMPLE_FILLED_RECORDS).map(r => {
  if (r.templateId === 'tpl-gujarat-job-card' && r.images) {
    if (!r.images['jc-p1-photo-head'] && (r.images['jc-p2-photo-head'] || r.images['jc-img-photo'])) {
      return {
        ...r,
        images: {
          ...r.images,
          'jc-p1-photo-head': r.images['jc-p2-photo-head'] || r.images['jc-img-photo']
        }
      };
    }
  }
  return r;
});

const initialState: RecordsState = {
  items: initialRecords,
  activeRecordId: initialRecords.length > 0 ? initialRecords[0].id : (SAMPLE_FILLED_RECORDS[0]?.id || null)
};

export const recordsSlice = createSlice({
  name: 'records',
  initialState,
  reducers: {
    setRecords: (state, action: PayloadAction<FilledFormRecord[]>) => {
      state.items = action.payload;
      // Preserve active record selection if it still exists, otherwise select the first record
      if (state.activeRecordId && !action.payload.some(r => r.id === state.activeRecordId)) {
        state.activeRecordId = action.payload[0]?.id || null;
      } else if (!state.activeRecordId) {
        state.activeRecordId = action.payload[0]?.id || null;
      }
      saveRecords(state.items);
    },
    addRecord: (state, action: PayloadAction<FilledFormRecord>) => {
      // Replace existing or prepend
      const existingIdx = state.items.findIndex(r => r.id === action.payload.id);
      if (existingIdx >= 0) {
        state.items[existingIdx] = action.payload;
      } else {
        state.items.unshift(action.payload);
      }
      state.activeRecordId = action.payload.id;
      saveRecords(state.items);
    },
    deleteRecord: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(r => r.id !== action.payload);
      if (state.activeRecordId === action.payload) {
        state.activeRecordId = state.items[0]?.id || null;
      }
      saveRecords(state.items);
    },
    setActiveRecordId: (state, action: PayloadAction<string | null>) => {
      state.activeRecordId = action.payload;
    }
  }
});


export const { setRecords, addRecord, deleteRecord, setActiveRecordId } = recordsSlice.actions;
export default recordsSlice.reducer;
