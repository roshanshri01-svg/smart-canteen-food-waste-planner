import { useContext } from 'react';
import { CanteenContext, type CanteenContextValue } from './canteenContextValue';

export function useCanteen(): CanteenContextValue {
  const ctx = useContext(CanteenContext);
  if (!ctx) {
    throw new Error('useCanteen must be used inside CanteenProvider');
  }
  return ctx;
}
