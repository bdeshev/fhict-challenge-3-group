import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Plant } from '../types';

export type SelectPlantOptions = {
  firstMeetingAfterPairing?: boolean;
};

export type PlantContextValue = {
  selectedPlant: Plant | null;
  firstMeetingAfterPairing: boolean;
  selectPlant: (plant: Plant, options?: SelectPlantOptions) => void;
  updatePlant: (updates: Partial<Plant>) => void;
  clearPlant: () => void;
  setFirstMeetingAfterPairing: (value: boolean) => void;
};

const PlantContext = createContext<PlantContextValue | undefined>(undefined);

export function PlantProvider({ children }: { children: React.ReactNode }) {
  const [selectedPlant, setSelectedPlant] = useState<Plant | null>(null);
  const [firstMeetingAfterPairing, setFirstMeetingAfterPairing] = useState(false);

  const selectPlant = useCallback((plant: Plant, options: SelectPlantOptions = {}) => {
    setSelectedPlant(plant);
    setFirstMeetingAfterPairing(options.firstMeetingAfterPairing ?? false);
  }, []);

  const updatePlant = useCallback((updates: Partial<Plant>) => {
    setSelectedPlant((current) => current ? { ...current, ...updates } : null);
  }, []);

  const clearPlant = useCallback(() => {
    setSelectedPlant(null);
    setFirstMeetingAfterPairing(false);
  }, []);

  const value = useMemo<PlantContextValue>(() => ({
    selectedPlant,
    firstMeetingAfterPairing,
    selectPlant,
    updatePlant,
    clearPlant,
    setFirstMeetingAfterPairing,
  }), [selectedPlant, firstMeetingAfterPairing, selectPlant, updatePlant, clearPlant]);

  return <PlantContext.Provider value={value}>{children}</PlantContext.Provider>;
}

export function usePlant(): PlantContextValue {
  const context = useContext(PlantContext);
  if (!context) throw new Error('usePlant must be used within PlantProvider');
  return context;
}
