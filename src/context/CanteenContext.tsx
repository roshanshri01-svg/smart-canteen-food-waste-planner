import React, { useEffect, useMemo, useState } from 'react';
import {
  generateInitialDataset,
  INITIAL_FORECAST_CONFIG,
  INITIAL_MENU_ITEMS,
  INITIAL_PLANNED_EVENTS,
} from '../data/sampleDataset';
import type {
  DailyServiceRecord,
  DayType,
  ForecastConfig,
  ManagerOverride,
  MenuItem,
  PlannedEvent,
} from '../types/canteen';
import {
  buildSystemAlerts,
  computeBacktestMetrics,
  computeItemForecasts,
} from '../utils/forecastEngine';
import { CanteenContext, type CanteenContextValue } from './canteenContextValue';

const STORAGE_KEY = 'smart_canteen_ml05_state_v1';

interface PersistedState {
  menuItems: MenuItem[];
  records: DailyServiceRecord[];
  plannedEvents: PlannedEvent[];
  config: ForecastConfig;
  overrides: Record<string, ManagerOverride>;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (
        Array.isArray(parsed.menuItems) &&
        Array.isArray(parsed.records) &&
        Array.isArray(parsed.plannedEvents) &&
        parsed.config
      ) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean initial data if storage is unavailable or corrupt
  }
  return {
    menuItems: INITIAL_MENU_ITEMS,
    records: generateInitialDataset(),
    plannedEvents: INITIAL_PLANNED_EVENTS,
    config: INITIAL_FORECAST_CONFIG,
    overrides: {},
  };
}

export const CanteenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const forecasts = useMemo(
    () =>
      computeItemForecasts(
        state.menuItems,
        state.records,
        state.config,
        state.plannedEvents,
        state.overrides
      ),
    [state.menuItems, state.records, state.config, state.plannedEvents, state.overrides]
  );

  const backtest = useMemo(
    () => computeBacktestMetrics(state.menuItems, state.records, state.config),
    [state.menuItems, state.records, state.config]
  );

  const alerts = useMemo(
    () => buildSystemAlerts(state.records, forecasts),
    [state.records, forecasts]
  );

  const updateConfig = (patch: Partial<ForecastConfig>) => {
    setState((prev) => ({ ...prev, config: { ...prev.config, ...patch } }));
  };

  const setManagerOverride = (itemId: string, qty: number, reason: string) => {
    setState((prev) => ({
      ...prev,
      overrides: {
        ...prev.overrides,
        [itemId]: {
          item_id: itemId,
          override_qty: qty,
          reason: reason.trim() || 'Manager manual adjustment',
          updated_at: new Date().toISOString(),
        },
      },
    }));
  };

  const clearManagerOverride = (itemId: string) => {
    setState((prev) => {
      const next = { ...prev.overrides };
      delete next[itemId];
      return { ...prev, overrides: next };
    });
  };

  const clearAllOverrides = () => {
    setState((prev) => ({ ...prev, overrides: {} }));
  };

  const toggleEventStatus = (eventId: string) => {
    setState((prev) => ({
      ...prev,
      plannedEvents: prev.plannedEvents.map((ev) =>
        ev.id === eventId
          ? { ...ev, status: ev.status === 'Active' ? 'Cancelled' : 'Active' }
          : ev
      ),
    }));
  };

  const addPlannedEvent = (event: Omit<PlannedEvent, 'id'>) => {
    const id = `EVT-${Date.now().toString().slice(-4)}`;
    setState((prev) => ({
      ...prev,
      plannedEvents: [{ ...event, id }, ...prev.plannedEvents],
    }));
  };

  const deletePlannedEvent = (eventId: string) => {
    setState((prev) => ({
      ...prev,
      plannedEvents: prev.plannedEvents.filter((ev) => ev.id !== eventId),
    }));
  };

  const addMenuItem = (item: MenuItem) => {
    setState((prev) => ({
      ...prev,
      menuItems: [...prev.menuItems, item],
    }));
  };

  const updateMenuItem = (updated: MenuItem) => {
    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => (m.item_id === updated.item_id ? updated : m)),
    }));
  };

  const deleteMenuItem = (itemId: string) => {
    setState((prev) => {
      const nextOverrides = { ...prev.overrides };
      delete nextOverrides[itemId];
      return {
        ...prev,
        menuItems: prev.menuItems.filter((m) => m.item_id !== itemId),
        records: prev.records.filter((r) => r.item_id !== itemId),
        overrides: nextOverrides,
      };
    });
  };

  const restockItem = (itemId: string, addedUnits: number) => {
    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.item_id === itemId
          ? { ...m, current_stock_units: Math.max(0, m.current_stock_units + addedUnits) }
          : m
      ),
    }));
  };

  const adjustStockUnits = (itemId: string, newStockUnits: number) => {
    const clamped = Math.max(0, Math.round(newStockUnits));
    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.item_id === itemId ? { ...m, current_stock_units: clamped } : m
      ),
    }));
  };

  const addServiceRecord = (record: Omit<DailyServiceRecord, 'id'>) => {
    const id = `${record.service_date}-${record.item_id}-${Date.now().toString().slice(-4)}`;
    setState((prev) => ({
      ...prev,
      records: [...prev.records, { ...record, id }],
    }));
  };

  const resolveReconciliation = (
    recordId: string,
    documentedDisposal: number,
    note: string
  ) => {
    setState((prev) => ({
      ...prev,
      records: prev.records.map((r) =>
        r.id === recordId
          ? {
              ...r,
              documented_disposal: documentedDisposal,
              disposal_note: note,
            }
          : r
      ),
    }));
  };

  const toggleClosureDay = (serviceDate: string, newDayType: DayType = 'Regular') => {
    setState((prev) => ({
      ...prev,
      records: prev.records.map((r) =>
        r.service_date === serviceDate
          ? {
              ...r,
              day_type: r.day_type === 'Closure' ? newDayType : 'Closure',
            }
          : r
      ),
    }));
  };

  const resetDemoData = () => {
    const fresh: PersistedState = {
      menuItems: INITIAL_MENU_ITEMS,
      records: generateInitialDataset(),
      plannedEvents: INITIAL_PLANNED_EVENTS,
      config: INITIAL_FORECAST_CONFIG,
      overrides: {},
    };
    setState(fresh);
  };

  const value: CanteenContextValue = {
    ...state,
    forecasts,
    backtest,
    alerts,
    updateConfig,
    setManagerOverride,
    clearManagerOverride,
    clearAllOverrides,
    toggleEventStatus,
    addPlannedEvent,
    deletePlannedEvent,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    restockItem,
    adjustStockUnits,
    addServiceRecord,
    resolveReconciliation,
    toggleClosureDay,
    resetDemoData,
  };

  return <CanteenContext.Provider value={value}>{children}</CanteenContext.Provider>;
};
