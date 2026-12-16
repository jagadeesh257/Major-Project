import { useState } from 'react';
import type { ReactNode } from 'react';
import type { DatasetProfile } from '../types';
import { AppContext } from './appContextDef';

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [fileId, setFileId] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);

  const setDatasetInfo = (id: string, name: string, prof: DatasetProfile) => {
    setFileId(id);
    setFileName(name);
    setProfile(prof);
  };

  const clearDatasetInfo = () => {
    setFileId(null);
    setFileName(null);
    setProfile(null);
  };

  return (
    <AppContext.Provider value={{ fileId, fileName, profile, setDatasetInfo, clearDatasetInfo }}>
      {children}
    </AppContext.Provider>
  );
};
