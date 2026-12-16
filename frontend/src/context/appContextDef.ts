import { createContext, useContext } from 'react';
import type { DatasetProfile } from '../types';

export interface AppState {
  fileId: string | null;
  fileName: string | null;
  profile: DatasetProfile | null;
  setDatasetInfo: (fileId: string, fileName: string, profile: DatasetProfile) => void;
  clearDatasetInfo: () => void;
}

export const AppContext = createContext<AppState | undefined>(undefined);

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
