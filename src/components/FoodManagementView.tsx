import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChefHat,
  Edit3,
  IndianRupee,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useCanteen } from '../context/useCanteen';
import type { MealSlot, MenuItem, PriceBand } from '../types/canteen';

interface ItemFormState {
  name: string;
  category: MenuItem['category'];
  meal_slot: MealSlot;
  price_band: PriceBand;
  unit_cost: string;
  selling_price: string;
  shortage_penalty: string;
  shelf_life_hours: string;
  max_safe_batch: string;
  current_stock_units: string;
  reorder_threshold: string;
}

const DEFAULT_FORM: ItemFormState = {
  name: '',
  category: 'Hot Meal',
  meal_slot: 'Lunch',
  price_band: 'Standard',
  unit_cost: '35',
  selling_price: '80',
  shortage_penalty: '20',
  shelf_life_hours: '3',
  max_safe_batch: '150',
  current_stock_units: '180',
  reorder_threshold: '50',
};

function formFromItem(item: MenuItem): ItemFormState {
  return {
    name: item.name,
    category: item.category,
    meal_slot: item.meal_slot,
    price_band: item.price_band,
    unit_cost: String(item.unit_cost),
    selling_price: String(item.selling_price),
    shortage_penalty: String(item.shortage_penalty),
    shelf_life_hours: String(item.shelf_life_hours),
    max_safe_batch: String(item.max_safe_batch),
    current_stock_units: String(item.current_stock_units),
    reorder_threshold: String(item.reorder_threshold),
  };
}

export const FoodManagementView: React.FC = () => {
  const { menuItems, forecasts, addMenuItem, updateMenuItem, deleteMenuItem } = useCanteen();

  const [searchTerm, setSearchTerm] = useState('');
  const [slotFilter, setSlotFilter] = useState<'ALL' | MealSlot>('ALL');
  const [bandFilter, setBandFilter] = useState<'ALL' | PriceBand>('ALL');

  const [formMode, setFormMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [form, setForm] = useState<ItemFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const forecastMap = useMemo(
    () => new Map(forecasts.map((f) => [f.item.item_id, f])),
    [forecasts]
  );

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (slotFilter !== 'ALL' && item.meal_slot !== slotFilter) return false;
      if (bandFilter !== 'ALL' && item.price_band !== bandFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.item_id.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, slotFilter, bandFilter, searchTerm]);

  const summary = useMemo(() => {
    const total = menuItems.length;
    const avgMargin =
      total > 0
        ? Math.round(
            menuItems.reduce((acc, m) => acc + (m.selling_price - m.unit_cost), 0) / total
          )
        : 0;
    const lowStock = menuItems.filter((m) => {
      const planned = forecastMap.get(m.item_id)?.effective_qty ?? 0;
      return m.current_stock_units <= m.reorder_threshold || m.current_stock_units < planned;
    }).length;
    const breakfast = menuItems.filter((m) => m.meal_slot === 'Breakfast').length;
    const lunch = menuItems.filter((m) => m.meal_slot === 'Lunch').length;
    const snacks = menuItems.filter((m) => m.meal_slot === 'Snacks').length;
    return { total, avgMargin, lowStock, breakfast, lunch, snacks };
  }, [menuItems, forecastMap]);

  const openAddForm = () => {
    setForm(DEFAULT_FORM);
    setEditingItemId(null);
    setFormError('');
    setFormMode('add');
  };

  const openEditForm = (item: MenuItem) => {
    setForm(formFromItem(item));
    setEditingItemId(item.item_id);
    setFormError('');
    setFormMode('edit');
  };

  const closeForm = () => {
    setFormMode('closed');
    setEditingItemId(null);
    setFormError('');
  };

  const generateNextItemId = (): string => {
    const maxNum = menuItems.reduce((max, item) => {
      const match = item.item_id.match(/(\d+)$/);
      const num = match ? Number(match[1]) : 0;
      return Math.max(max, num);
    }, 0);
    return `ITM-${String(maxNum + 1).padStart(2, '0')}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const category = form.category;
    const cost = Number(form.unit_cost);
    const price = Number(form.selling_price);
    const penalty = Number(form.shortage_penalty);
    const shelf = Number(form.shelf_life_hours);
    const maxBatch = Number(form.max_safe_batch);
    const stock = Number(form.current_stock_units);
    const reorder = Number(form.reorder_threshold);

    if (name.length < 2) {
      setFormError('Food item name must be at least 2 characters.');
      return;
    }
    if (
      [cost, price, shelf, maxBatch].some((n) => !Number.isFinite(n) || n <= 0) ||
      [penalty, stock, reorder].some((n) => !Number.isFinite(n) || n < 0)
    ) {
      setFormError('Please enter valid positive numbers for costs, shelf-life, and batch cap.');
      return;
    }
    if (price <= cost) {
      setFormError('Selling price must be greater than unit preparation cost.');
      return;
    }

    const builtItem: MenuItem = {
      item_id: formMode === 'edit' && editingItemId ? editingItemId : generateNextItemId(),
      name,
      category,
      meal_slot: form.meal_slot,
      price_band: form.price_band,
      unit_cost: Math.round(cost),
      selling_price: Math.round(price),
      shortage_penalty: Math.round(penalty),
      shelf_life_hours: Number(shelf.toFixed(1)),
      max_safe_batch: Math.round(maxBatch),
      current_stock_units: Math.round(stock),
      reorder_threshold: Math.round(reorder),
      perishability_tier: shelf <= 2.5 ? 'High' : shelf <= 3.5 ? 'Medium' : 'Low',
    };

    if (formMode === 'edit' && editingItemId) {
      updateMenuItem(builtItem);
    } else {
      addMenuItem(builtItem);
    }
    closeForm();
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Menu Items
            </span>
            <div className="rounded-xl bg-[#0B1F2A]/5 p-2 text-[#0B1F2A]">
              <UtensilsCrossed className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold text-[#0B1F2A] tabular-nums">
            {summary.total}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Persisted automatically in LocalStorage
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Meal Slot Mix
            </span>
            <div className="rounded-xl bg-emerald-50 p-2 text-[#10B981]">
              <Layers className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2 text-sm font-bold text-[#0B1F2A] tabular-nums">
            <span>{summary.breakfast} Bkf</span>
            <span className="text-slate-300">/</span>
            <span>{summary.lunch} Lch</span>
            <span className="text-slate-300">/</span>
            <span>{summary.snacks} Snk</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Breakfast, Lunch & Evening Snacks</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Avg Gross Margin
            </span>
            <div className="rounded-xl bg-emerald-50 p-2 text-[#10B981]">
              <IndianRupee className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold text-[#0B1F2A] tabular-nums">
            ₹{summary.avgMargin}
          </div>
          <p className="mt-1 text-xs text-slate-500">Per portion sold across menu</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Stock Attention
            </span>
            <div className="rounded-xl bg-amber-50 p-2 text-[#F59E0B]">
              <ChefHat className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold text-[#0B1F2A] tabular-nums">
            {summary.lowStock}
          </div>
          <p className="mt-1 text-xs text-slate-500">Items low or short for next plan</p>
        </div>
      </div>

      {/* Main Food Management Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Canteen Menu Catalog (Add, Edit & Delete)
            </h2>
            <p className="text-xs text-slate-500">
              Manage food items, unit economics, shelf-life batch limits, and reorder thresholds. Changes update forecasts & alerts instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#0B1F2A] shadow-xs transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" /> Add Food Item
          </button>
        </div>

        {/* Add / Edit Food Item Form */}
        {formMode !== 'closed' && (
          <form
            onSubmit={handleSubmit}
            className="mb-6 rounded-2xl border border-emerald-200 bg-[#F8FAFC] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0B1F2A] text-white">
                  {formMode === 'edit' ? <Edit3 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                </span>
                <h3 className="text-sm font-bold text-[#0B1F2A]">
                  {formMode === 'edit'
                    ? `Edit Food Item (${editingItemId})`
                    : 'Add New Food Item'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-[#0B1F2A]"
                aria-label="Close food form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Food Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Chole Bhature"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as MenuItem['category'] })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
                >
                  <option value="Hot Meal">Hot Meal</option>
                  <option value="Perishable Bowl">Perishable Bowl</option>
                  <option value="Snack & Beverage">Snack & Beverage</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Meal Slot
                </label>
                <select
                  value={form.meal_slot}
                  onChange={(e) => setForm({ ...form, meal_slot: e.target.value as MealSlot })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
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
                  value={form.price_band}
                  onChange={(e) => setForm({ ...form, price_band: e.target.value as PriceBand })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
                >
                  <option value="Budget">Budget</option>
                  <option value="Standard">Standard</option>
                  <option value="Premium">Premium</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Unit Prep Cost (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.unit_cost}
                  onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.selling_price}
                  onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Shortage Penalty (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.shortage_penalty}
                  onChange={(e) => setForm({ ...form, shortage_penalty: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Shelf-Life (hours)
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  required
                  value={form.shelf_life_hours}
                  onChange={(e) => setForm({ ...form, shelf_life_hours: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Max Safe Batch (units)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.max_safe_batch}
                  onChange={(e) => setForm({ ...form, max_safe_batch: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Available Stock (portions)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.current_stock_units}
                  onChange={(e) => setForm({ ...form, current_stock_units: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Reorder Alert Threshold (units)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.reorder_threshold}
                  onChange={(e) => setForm({ ...form, reorder_threshold: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              {formError && (
                <span className="text-xs font-semibold text-amber-800">{formError}</span>
              )}
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F2A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132F3F]"
              >
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                {formMode === 'edit' ? 'Update Food Item' : 'Save Food Item'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search food name, ID, or category..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-8 pr-3 text-xs outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value as 'ALL' | MealSlot)}
              aria-label="Filter by meal slot"
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
            >
              <option value="ALL">All Meal Slots</option>
              <option value="Breakfast">Breakfast</option>
              <option value="Lunch">Lunch</option>
              <option value="Snacks">Snacks</option>
            </select>

            <select
              value={bandFilter}
              onChange={(e) => setBandFilter(e.target.value as 'ALL' | PriceBand)}
              aria-label="Filter by price band"
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
            >
              <option value="ALL">All Price Bands</option>
              <option value="Budget">Budget</option>
              <option value="Standard">Standard</option>
              <option value="Premium">Premium</option>
            </select>
          </div>
        </div>

        {/* Food Items Table */}
        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-8 text-center text-xs text-slate-500">
            No food items match your filters. Click <span className="font-semibold text-[#0B1F2A]">Add Food Item</span> to add a new dish.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Item & Category</th>
                  <th className="py-2.5 pr-4">Slot / Band</th>
                  <th className="py-2.5 pr-4 text-right">Cost / Price</th>
                  <th className="py-2.5 pr-4 text-right">Margin</th>
                  <th className="py-2.5 pr-4 text-right">Shelf-Life / Cap</th>
                  <th className="py-2.5 pr-4 text-right">Stock</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const margin = item.selling_price - item.unit_cost;
                  const fc = forecastMap.get(item.item_id);
                  const planned = fc?.effective_qty ?? 0;
                  const isShort = item.current_stock_units < planned;
                  const isLow = item.current_stock_units <= item.reorder_threshold;
                  const isConfirmingDelete = confirmDeleteId === item.item_id;

                  return (
                    <tr key={item.item_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                            {item.item_id}
                          </span>
                          <span className="font-semibold text-[#0B1F2A]">{item.name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.category} · Perishability: {item.perishability_tier}
                        </div>
                      </td>

                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#0B1F2A]">{item.meal_slot}</div>
                        <div className="text-[11px] text-slate-500">{item.price_band}</div>
                      </td>

                      <td className="py-3 pr-4 text-right font-mono tabular-nums">
                        <span className="text-slate-500">₹{item.unit_cost}</span> /{' '}
                        <span className="font-semibold text-[#0B1F2A]">₹{item.selling_price}</span>
                      </td>

                      <td className="py-3 pr-4 text-right font-mono font-semibold text-[#10B981] tabular-nums">
                        +₹{margin}
                      </td>

                      <td className="py-3 pr-4 text-right font-mono text-slate-600 tabular-nums">
                        {item.shelf_life_hours}h · Max {item.max_safe_batch}u
                      </td>

                      <td className="py-3 pr-4 text-right">
                        <div className="font-mono font-bold text-[#0B1F2A] tabular-nums">
                          {item.current_stock_units} u
                        </div>
                        {isShort ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                            <AlertTriangle className="h-2.5 w-2.5" /> Short for {planned}u
                          </span>
                        ) : isLow ? (
                          <span className="text-[10px] font-semibold text-amber-600">
                            Low (&le;{item.reorder_threshold})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-2.5 w-2.5" /> Healthy
                          </span>
                        )}
                      </td>

                      <td className="py-3 text-right">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                deleteMenuItem(item.item_id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-[#0B1F2A] hover:bg-amber-400"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F2A] transition hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#10B981]" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.item_id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-800 transition hover:border-amber-300 hover:bg-amber-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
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
        )}
      </div>
    </div>
  );
};
