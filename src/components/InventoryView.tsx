import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  PackageMinus,
  PackagePlus,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useCanteen } from '../context/useCanteen';
import type {
  DataSourceType,
  DayType,
  EventFlag,
  MealSlot,
  MenuItem,
  PriceBand,
  WeatherCondition,
} from '../types/canteen';
import { checkReconciliation, isStockOutCensored } from '../utils/forecastEngine';

export const InventoryView: React.FC = () => {
  const {
    menuItems,
    records,
    forecasts,
    alerts,
    addMenuItem,
    restockItem,
    adjustStockUnits,
    addServiceRecord,
    resolveReconciliation,
    toggleClosureDay,
  } = useCanteen();

  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [stockInput, setStockInput] = useState<string>('');

  // Add Menu Item form
  const [showAddItem, setShowAddItem] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlot, setNewSlot] = useState<MealSlot>('Lunch');
  const [newPriceBand, setNewPriceBand] = useState<PriceBand>('Standard');
  const [newCost, setNewCost] = useState('35');
  const [newPrice, setNewPrice] = useState('80');
  const [newPenalty, setNewPenalty] = useState('20');
  const [newShelfLife, setNewShelfLife] = useState('3');
  const [newMaxBatch, setNewMaxBatch] = useState('160');
  const [newStock, setNewStock] = useState('180');
  const [itemError, setItemError] = useState('');

  // Add Daily Log Entry form
  const [showLogForm, setShowLogForm] = useState(false);
  const [logDate, setLogDate] = useState('2026-12-13');
  const [logItemId, setLogItemId] = useState(menuItems[0]?.item_id || 'ITM-01');
  const [logPrepared, setLogPrepared] = useState('120');
  const [logSold, setLogSold] = useState('112');
  const [logLeftover, setLogLeftover] = useState('8');
  const [logDisposal, setLogDisposal] = useState('0');
  const [logDayType, setLogDayType] = useState<DayType>('Regular');
  const [logEventFlag, setLogEventFlag] = useState<EventFlag>('None');
  const [logWeather, setLogWeather] = useState<WeatherCondition>('Pleasant');
  const [logSource, setLogSource] = useState<DataSourceType>('ObservedSpotCount');
  const [logStockoutTime, setLogStockoutTime] = useState('');
  const [logError, setLogError] = useState('');

  // Ledger filters
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | DataSourceType>('ALL');
  const [issueFilter, setIssueFilter] = useState<
    'ALL' | 'CENSORED' | 'MISMATCH' | 'CLOSURE' | 'SURPRISE'
  >('ALL');

  const forecastMap = useMemo(
    () => new Map(forecasts.map((f) => [f.item.item_id, f])),
    [forecasts]
  );
  const itemMap = useMemo(
    () => new Map(menuItems.map((m) => [m.item_id, m])),
    [menuItems]
  );

  const handleCreateMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Number(newCost);
    const price = Number(newPrice);
    const penalty = Number(newPenalty);
    const shelf = Number(newShelfLife);
    const maxBatch = Number(newMaxBatch);
    const stock = Number(newStock);

    if (newName.trim().length < 2) {
      setItemError('Item name must be at least 2 characters.');
      return;
    }
    if ([cost, price, penalty, shelf, maxBatch, stock].some((n) => !Number.isFinite(n) || n <= 0)) {
      setItemError('All numeric fields must be positive numbers.');
      return;
    }
    if (price <= cost) {
      setItemError('Selling price should exceed unit preparation cost.');
      return;
    }

    const maxNum = menuItems.reduce((max, item) => {
      const match = item.item_id.match(/(\d+)$/);
      return Math.max(max, match ? Number(match[1]) : 0);
    }, 0);
    const newItem: MenuItem = {
      item_id: `ITM-${String(maxNum + 1).padStart(2, '0')}`,
      name: newName.trim(),
      category: newSlot === 'Snacks' ? 'Snack & Beverage' : 'Hot Meal',
      meal_slot: newSlot,
      price_band: newPriceBand,
      unit_cost: cost,
      selling_price: price,
      shortage_penalty: penalty,
      shelf_life_hours: shelf,
      max_safe_batch: maxBatch,
      current_stock_units: stock,
      reorder_threshold: Math.round(maxBatch * 0.35),
      perishability_tier: shelf <= 2.5 ? 'High' : shelf <= 3.5 ? 'Medium' : 'Low',
    };
    addMenuItem(newItem);
    setNewName('');
    setItemError('');
    setShowAddItem(false);
  };

  const handleCreateLogEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const item = itemMap.get(logItemId);
    if (!item) {
      setLogError('Select a valid menu item.');
      return;
    }
    const prep = Number(logPrepared);
    const sold = Number(logSold);
    const leftover = Number(logLeftover);
    const disposal = Number(logDisposal);

    if (
      [prep, sold, leftover, disposal].some(
        (n) => !Number.isFinite(n) || !Number.isInteger(n) || n < 0
      )
    ) {
      setLogError('Quantities must be non-negative whole numbers.');
      return;
    }
    if (sold > prep) {
      setLogError('Units sold cannot exceed units prepared.');
      return;
    }
    if (prep !== sold + leftover + disposal) {
      setLogError(
        `FR-01 Reconciliation Error: Prepared (${prep}) must equal Sold (${sold}) + Leftover (${leftover}) + Documented Disposal (${disposal}).`
      );
      return;
    }
    if (!logDate) {
      setLogError('Service date is required.');
      return;
    }

    addServiceRecord({
      service_date: logDate,
      meal_slot: item.meal_slot,
      item_id: item.item_id,
      units_prepared: prep,
      units_sold: sold,
      leftover_units: leftover,
      documented_disposal: disposal,
      price_band: item.price_band,
      event_flag: logEventFlag,
      day_type: logDayType,
      weather: logWeather,
      data_source: logSource,
      stock_out_time: leftover === 0 && prep > 0 ? logStockoutTime || '13:00' : undefined,
    });
    setLogError('');
    setShowLogForm(false);
  };

  const filteredRecords = useMemo(() => {
    return [...records]
      .sort((a, b) => b.service_date.localeCompare(a.service_date))
      .filter((r) => {
        if (sourceFilter !== 'ALL' && r.data_source !== sourceFilter) return false;
        if (issueFilter === 'CENSORED' && !isStockOutCensored(r)) return false;
        if (issueFilter === 'MISMATCH' && checkReconciliation(r).isValid) return false;
        if (issueFilter === 'CLOSURE' && r.day_type !== 'Closure') return false;
        if (issueFilter === 'SURPRISE' && !r.is_surprise_day) return false;
        if (searchTerm.trim()) {
          const item = itemMap.get(r.item_id);
          const q = searchTerm.toLowerCase();
          return (
            r.service_date.includes(q) ||
            r.item_id.toLowerCase().includes(q) ||
            (item?.name.toLowerCase().includes(q) ?? false) ||
            r.meal_slot.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [records, sourceFilter, issueFilter, searchTerm, itemMap]);

  const handleExportCsv = () => {
    const header = [
      'service_date',
      'meal_slot',
      'item_id',
      'units_prepared',
      'units_sold',
      'leftover_units',
      'documented_disposal',
      'price_band',
      'event_flag',
      'day_type',
      'weather',
      'data_source',
      'censored_stockout',
    ].join(',');
    const rows = filteredRecords.map((r) =>
      [
        r.service_date,
        r.meal_slot,
        r.item_id,
        r.units_prepared,
        r.units_sold,
        r.leftover_units,
        r.documented_disposal,
        r.price_band,
        r.event_flag,
        r.day_type,
        r.weather,
        r.data_source,
        isStockOutCensored(r) ? 'true' : 'false',
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `canteen_reconciled_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stockShortageItems = useMemo(() => {
    return menuItems
      .map((item) => {
        const fc = forecastMap.get(item.item_id);
        const planned = fc?.effective_qty ?? 0;
        const deficit = Math.max(0, planned - item.current_stock_units);
        const low = item.current_stock_units <= item.reorder_threshold;
        return { item, planned, deficit, low };
      })
      .filter((x) => x.deficit > 0 || x.low);
  }, [menuItems, forecastMap]);

  const stockoutAlerts = useMemo(
    () =>
      alerts.filter(
        (a) => a.category === 'Stock-Out Censoring' || a.category === 'Inventory Stock'
      ),
    [alerts]
  );

  return (
    <div className="space-y-6">
      {/* Dedicated Stock-out Alerts & Shortage Warnings Panel */}
      <div className="rounded-2xl border border-amber-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-amber-100 p-2 text-[#F59E0B]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Stock-out Alerts & Shortage Warnings
              </h2>
              <p className="text-xs text-slate-500">
                Real-time inventory shortages for the next prep plan, low-stock reorder alerts, and early sell-out warnings
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            {stockShortageItems.length} Stock Warnings · {stockoutAlerts.length} System Alerts
          </span>
        </div>

        {stockShortageItems.length === 0 && stockoutAlerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
            All food items have sufficient stock for the next service plan and exceed reorder thresholds.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {stockShortageItems.map(({ item, planned, deficit }) => (
              <div
                key={item.item_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-[#0B1F2A]">
                    <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
                    <span>{item.name}</span>
                    <span className="font-mono text-[11px] text-slate-500">({item.item_id})</span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Available: <strong className="font-mono">{item.current_stock_units} u</strong> · Next Prep:{' '}
                    <strong className="font-mono">{planned} u</strong> · Threshold:{' '}
                    <strong className="font-mono">{item.reorder_threshold} u</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {deficit > 0 && (
                    <button
                      type="button"
                      onClick={() => restockItem(item.item_id, deficit + 25)}
                      className="rounded-lg bg-[#0B1F2A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132F3F]"
                    >
                      Cover Deficit (+{deficit + 25} u)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => restockItem(item.item_id, 50)}
                    className="rounded-lg bg-[#10B981] px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F2A] hover:bg-emerald-400"
                  >
                    +50 u
                  </button>
                </div>
              </div>
            ))}

            {stockoutAlerts.slice(0, 4).map((al) => (
              <div
                key={al.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0B1F2A]">{al.title}</span>
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    {al.category}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 leading-relaxed">{al.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Menu Item & Ingredient Stock Management */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Food Item Inventory, Shelf-Life & Stock Control
            </h2>
            <p className="text-xs text-slate-500">
              Manage active menu items, raw-portion stock availability, reorder thresholds, and NFR-01 shelf-life limits.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddItem((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F2A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#132F3F]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Menu Item
          </button>
        </div>

        {showAddItem && (
          <form
            onSubmit={handleCreateMenuItem}
            className="mb-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Item Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Chole Bhature"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Meal Slot
                </label>
                <select
                  value={newSlot}
                  onChange={(e) => setNewSlot(e.target.value as MealSlot)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                >
                  <option value="Breakfast">Breakfast</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Snacks">Snacks</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Price Band
                </label>
                <select
                  value={newPriceBand}
                  onChange={(e) => setNewPriceBand(e.target.value as PriceBand)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                >
                  <option value="Budget">Budget</option>
                  <option value="Standard">Standard</option>
                  <option value="Premium">Premium</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Available Stock (portions)
                </label>
                <input
                  type="number"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Unit Cost (₹)
                </label>
                <input
                  type="number"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Shortage Penalty (₹)
                </label>
                <input
                  type="number"
                  value={newPenalty}
                  onChange={(e) => setNewPenalty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Max Safe Batch / Shelf (hrs)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={newMaxBatch}
                    onChange={(e) => setNewMaxBatch(e.target.value)}
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#10B981]"
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={newShelfLife}
                    onChange={(e) => setNewShelfLife(e.target.value)}
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              {itemError && <span className="text-xs font-medium text-amber-700">{itemError}</span>}
              <button
                type="button"
                onClick={() => setShowAddItem(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#10B981] px-4 py-1.5 text-xs font-semibold text-[#0B1F2A] hover:bg-emerald-400"
              >
                Save Menu Item
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Item ID & Name</th>
                <th className="py-2.5 pr-4">Slot / Band</th>
                <th className="py-2.5 pr-4 text-right">Shelf-Life / Cap</th>
                <th className="py-2.5 pr-4 text-right">Next Prep Plan</th>
                <th className="py-2.5 pr-4 text-right">Available Stock</th>
                <th className="py-2.5 pr-4">Stock Health</th>
                <th className="py-2.5 text-right">Quick Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {menuItems.map((item) => {
                const fc = forecastMap.get(item.item_id);
                const plannedQty = fc?.effective_qty ?? 0;
                const insufficient = item.current_stock_units < plannedQty;
                const low = item.current_stock_units <= item.reorder_threshold;

                return (
                  <tr key={item.item_id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <span className="font-mono text-[11px] text-slate-400">{item.item_id}</span>
                      <div className="font-semibold text-[#0B1F2A]">{item.name}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {item.meal_slot} · {item.price_band}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {item.shelf_life_hours}h · Max {item.max_safe_batch}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold text-[#0B1F2A] tabular-nums">
                      {plannedQty} u
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">
                      {item.current_stock_units} u
                    </td>
                    <td className="py-3 pr-4">
                      {insufficient ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3 w-3" /> Short for Plan
                        </span>
                      ) : low ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                          Low (&lt;{item.reorder_threshold})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" /> Healthy
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {editingStockId === item.item_id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={stockInput}
                            onChange={(e) => setStockInput(e.target.value)}
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs outline-none focus:border-[#10B981]"
                            aria-label={`Set stock for ${item.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = Number(stockInput);
                              if (Number.isFinite(parsed) && parsed >= 0) {
                                adjustStockUnits(item.item_id, parsed);
                              }
                              setEditingStockId(null);
                            }}
                            className="rounded-lg bg-[#10B981] px-2 py-1 text-[11px] font-semibold text-[#0B1F2A] hover:bg-emerald-400"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingStockId(null)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => restockItem(item.item_id, -10)}
                            title="Deduct 10 units"
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            <PackageMinus className="h-3.5 w-3.5 text-amber-600" /> -10
                          </button>
                          <button
                            type="button"
                            onClick={() => restockItem(item.item_id, 50)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0B1F2A] hover:border-emerald-200 hover:bg-emerald-50"
                          >
                            <PackagePlus className="h-3.5 w-3.5 text-[#10B981]" /> +50 u
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStockId(item.item_id);
                              setStockInput(String(item.current_stock_units));
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Set
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Service Ledger & FR-01 / NFR-03 Controls */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Reconciled Daily Service Ledger (SRS Sec. 05 Schema)
            </h2>
            <p className="text-xs text-slate-500">
              Enforces FR-01 (prepared = sold + leftover), flags stock-out censoring, and allows NFR-03 closure day correction.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLogForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-[#0B1F2A] transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" /> Log Daily Count
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F2A] hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {showLogForm && (
          <form
            onSubmit={handleCreateLogEntry}
            className="mb-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Service Date
                </label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Menu Item
                </label>
                <select
                  value={logItemId}
                  onChange={(e) => setLogItemId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#10B981]"
                >
                  {menuItems.map((m) => (
                    <option key={m.item_id} value={m.item_id}>
                      {m.name} ({m.meal_slot})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Prepared / Sold / Leftover
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={logPrepared}
                    onChange={(e) => setLogPrepared(e.target.value)}
                    placeholder="Prep"
                    className="w-1/3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    value={logSold}
                    onChange={(e) => setLogSold(e.target.value)}
                    placeholder="Sold"
                    className="w-1/3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="number"
                    value={logLeftover}
                    onChange={(e) => setLogLeftover(e.target.value)}
                    placeholder="Left"
                    className="w-1/3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Disposal / Stockout Time
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={logDisposal}
                    onChange={(e) => setLogDisposal(e.target.value)}
                    placeholder="Disp"
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={logStockoutTime}
                    onChange={(e) => setLogStockoutTime(e.target.value)}
                    placeholder="12:50"
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Source & Context
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={logSource}
                    onChange={(e) => setLogSource(e.target.value as DataSourceType)}
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]"
                  >
                    <option value="ObservedSpotCount">Observed Spot</option>
                    <option value="Synthetic">Synthetic</option>
                  </select>
                  <select
                    value={logDayType}
                    onChange={(e) => setLogDayType(e.target.value as DayType)}
                    className="w-1/2 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px]"
                  >
                    <option value="Regular">Regular</option>
                    <option value="Exam">Exam</option>
                    <option value="Weekend">Weekend</option>
                    <option value="Closure">Closure</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={logEventFlag}
                  onChange={(e) => setLogEventFlag(e.target.value as EventFlag)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="None">Event: None</option>
                  <option value="TechFest">TechFest</option>
                  <option value="SportsMeet">SportsMeet</option>
                  <option value="GuestLecture">GuestLecture</option>
                  <option value="ExamPrep">ExamPrep</option>
                </select>
                <select
                  value={logWeather}
                  onChange={(e) => setLogWeather(e.target.value as WeatherCondition)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="Pleasant">Pleasant</option>
                  <option value="Clear">Clear</option>
                  <option value="Rainy">Rainy</option>
                  <option value="Hot">Hot</option>
                </select>
              </div>
              <div className="flex items-center gap-3">
                {logError && <span className="text-xs font-medium text-amber-800">{logError}</span>}
                <button
                  type="button"
                  onClick={() => setShowLogForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B1F2A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#132F3F]"
                >
                  Validate & Record
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search date, item, or slot..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-8 pr-3 text-xs outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | DataSourceType)}
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium"
              aria-label="Filter by data source"
            >
              <option value="ALL">All Data Sources ({records.length})</option>
              <option value="ObservedSpotCount">Observed Spot Counts (2d)</option>
              <option value="Synthetic">Synthetic Log (4w)</option>
            </select>

            <select
              value={issueFilter}
              onChange={(e) =>
                setIssueFilter(
                  e.target.value as 'ALL' | 'CENSORED' | 'MISMATCH' | 'CLOSURE' | 'SURPRISE'
                )
              }
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium"
              aria-label="Filter by status"
            >
              <option value="ALL">All Records</option>
              <option value="CENSORED">Censored Stock-Outs Only</option>
              <option value="MISMATCH">FR-01 Mismatches Only</option>
              <option value="CLOSURE">Closure Days (NFR-03)</option>
              <option value="SURPRISE">Surprise Demand Day (Sec. 08)</option>
            </select>
          </div>
        </div>

        <div className="max-h-[460px] overflow-auto rounded-xl border border-slate-200/70">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Date & Source</th>
                <th className="px-3 py-2.5">Item & Slot</th>
                <th className="px-3 py-2.5">Context</th>
                <th className="px-3 py-2.5 text-right">Prep / Sold / Left</th>
                <th className="px-3 py-2.5">FR-01 & Censoring</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredRecords.slice(0, 80).map((rec) => {
                const item = itemMap.get(rec.item_id);
                const recon = checkReconciliation(rec);
                const censored = isStockOutCensored(rec);
                return (
                  <tr
                    key={rec.id}
                    className={
                      !recon.isValid
                        ? 'bg-amber-50/70'
                        : rec.is_surprise_day
                          ? 'bg-emerald-50/30'
                          : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-mono font-semibold text-[#0B1F2A]">
                        {rec.service_date}
                      </div>
                      <span
                        className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rec.data_source === 'ObservedSpotCount'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {rec.data_source === 'ObservedSpotCount' ? 'Observed Spot' : 'Synthetic'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#0B1F2A]">
                        {item?.name || rec.item_id}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rec.item_id} · {rec.meal_slot} · {rec.price_band}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      <div>
                        {rec.day_type} · {rec.weather}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Event: {rec.event_flag}
                        {rec.is_surprise_day && (
                          <span className="ml-1 font-semibold text-emerald-700">· Surprise!</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <span className="font-semibold text-[#0B1F2A]">{rec.units_prepared}</span> /{' '}
                      <span className="text-emerald-700 font-semibold">{rec.units_sold}</span> /{' '}
                      <span className="text-amber-700">{rec.leftover_units}</span>
                      {rec.documented_disposal > 0 && (
                        <div className="text-[10px] text-slate-400">
                          +{rec.documented_disposal} disp
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {recon.isValid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> {recon.status}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> Variance {recon.discrepancy}u
                          </span>
                        )}
                        {censored && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            Censored ({rec.stock_out_time || 'Sold Out'})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!recon.isValid && (
                          <button
                            type="button"
                            onClick={() =>
                              resolveReconciliation(
                                rec.id,
                                Math.max(0, recon.discrepancy),
                                'Documented kitchen spill/tray variance via FR-01 check'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F59E0B] px-2 py-1 text-[11px] font-semibold text-[#0B1F2A] hover:bg-amber-400"
                          >
                            <Wrench className="h-3 w-3" /> Fix FR-01
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleClosureDay(rec.service_date)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                        >
                          {rec.day_type === 'Closure' ? 'Unmark Closure' : 'Mark Closure'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Showing {Math.min(80, filteredRecords.length)} of {filteredRecords.length} matching records
          </span>
          <span>Schema: service_date, meal_slot, item_id, units_prepared, units_sold, leftover_units, price_band, event_flag, day_type</span>
        </div>
      </div>
    </div>
  );
};
