import { createContext } from 'react';
import type {
  BacktestMetrics,
  DailyServiceRecord,
  DayType,
  ForecastConfig,
  ItemForecast,
  ManagerOverride,
  MenuItem,
  PlannedEvent,
  SystemAlert,
} from '../types/canteen';

export interface CanteenContextValue {
  menuItems: MenuItem[];
  records: DailyServiceRecord[];
  plannedEvents: PlannedEvent[];
  config: ForecastConfig;
  overrides: Record<string, ManagerOverride>;
  forecasts: ItemForecast[];
  backtest: BacktestMetrics;
  alerts: SystemAlert[];
  updateConfig: (patch: Partial<ForecastConfig>) => void;
  setManagerOverride: (itemId: string, qty: number, reason: string) => void;
  clearManagerOverride: (itemId: string) => void;
  clearAllOverrides: () => void;
  toggleEventStatus: (eventId: string) => void;
  addPlannedEvent: (event: Omit<PlannedEvent, 'id'>) => void;
  deletePlannedEvent: (eventId: string) => void;
  addMenuItem: (item: MenuItem) => void;
  updateMenuItem: (item: MenuItem) => void;
  deleteMenuItem: (itemId: string) => void;
  restockItem: (itemId: string, addedUnits: number) => void;
  adjustStockUnits: (itemId: string, newStockUnits: number) => void;
  addServiceRecord: (record: Omit<DailyServiceRecord, 'id'>) => void;
  resolveReconciliation: (recordId: string, documentedDisposal: number, note: string) => void;
  toggleClosureDay: (serviceDate: string, newDayType?: DayType) => void;
  resetDemoData: () => void;
}

export const CanteenContext = createContext<CanteenContextValue | null>(null);
