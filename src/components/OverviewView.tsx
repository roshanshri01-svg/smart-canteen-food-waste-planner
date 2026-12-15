import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Info,
  PackageCheck,
  PieChart as PieChartIcon,
  ShieldAlert,
  TrendingDown,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCanteen } from '../context/useCanteen';
import {
  checkReconciliation,
  estimateUncensoredDemand,
  isStockOutCensored,
} from '../utils/forecastEngine';
import type { NavTab } from './Layout';

interface OverviewViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const { menuItems, records, forecasts, alerts, config } = useCanteen();
  const [dateWindow, setDateWindow] = useState<7 | 14 | 30>(14);
  const [selectedItemId, setSelectedItemId] = useState<string>('ALL');
  const [trendGranularity, setTrendGranularity] = useState<'daily' | 'weekly'>('daily');

  const itemMap = useMemo(() => {
    const map = new Map(menuItems.map((m) => [m.item_id, m]));
    return map;
  }, [menuItems]);

  // Filter records for summary & charts
  const filteredRecords = useMemo(() => {
    const allDates = Array.from(new Set(records.map((r) => r.service_date))).sort();
    const targetDates = new Set(allDates.slice(-dateWindow));
    return records.filter(
      (r) =>
        targetDates.has(r.service_date) &&
        (selectedItemId === 'ALL' || r.item_id === selectedItemId) &&
        (config.exclude_closure_days ? r.day_type !== 'Closure' : true)
    );
  }, [records, dateWindow, selectedItemId, config.exclude_closure_days]);

  const kpis = useMemo(() => {
    let prepared = 0;
    let sold = 0;
    let leftover = 0;
    let wasteCost = 0;
    let unmetCensoredUnits = 0;
    let lostSalesCost = 0;
    let censoredCount = 0;
    let mismatchCount = 0;

    filteredRecords.forEach((rec) => {
      const item = itemMap.get(rec.item_id);
      prepared += rec.units_prepared;
      sold += rec.units_sold;
      leftover += rec.leftover_units;
      if (item) {
        wasteCost += rec.leftover_units * item.unit_cost;
      }
      if (isStockOutCensored(rec)) {
        censoredCount += 1;
        const uncensored = estimateUncensoredDemand(rec, config.censoring_uplift_factor);
        const unmet = Math.max(0, uncensored - rec.units_sold);
        unmetCensoredUnits += unmet;
        if (item) {
          lostSalesCost +=
            unmet *
            ((item.selling_price - item.unit_cost) +
              item.shortage_penalty * config.shortage_penalty_multiplier);
        }
      }
      if (!checkReconciliation(rec).isValid) {
        mismatchCount += 1;
      }
    });

    const wastePct = prepared > 0 ? (leftover / prepared) * 100 : 0;
    const sellThroughPct = prepared > 0 ? (sold / prepared) * 100 : 0;

    return {
      prepared,
      sold,
      leftover,
      wasteCost: Math.round(wasteCost),
      unmetCensoredUnits,
      lostSalesCost: Math.round(lostSalesCost),
      wastePct: Number(wastePct.toFixed(1)),
      sellThroughPct: Number(sellThroughPct.toFixed(1)),
      censoredCount,
      mismatchCount,
    };
  }, [filteredRecords, itemMap, config.censoring_uplift_factor, config.shortage_penalty_multiplier]);

  // Daily chart data
  const dailyTrendData = useMemo(() => {
    const byDate = new Map<
      string,
      {
        date: string;
        shortDate: string;
        prepared: number;
        sold: number;
        leftover: number;
        uncensored: number;
        source: string;
      }
    >();

    filteredRecords.forEach((rec) => {
      const existing = byDate.get(rec.service_date) || {
        date: rec.service_date,
        shortDate: rec.service_date.slice(5),
        prepared: 0,
        sold: 0,
        leftover: 0,
        uncensored: 0,
        source: rec.data_source,
      };
      existing.prepared += rec.units_prepared;
      existing.sold += rec.units_sold;
      existing.leftover += rec.leftover_units;
      existing.uncensored += estimateUncensoredDemand(rec, config.censoring_uplift_factor);
      if (rec.data_source === 'ObservedSpotCount') {
        existing.source = 'ObservedSpotCount';
      }
      byDate.set(rec.service_date, existing);
    });

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredRecords, config.censoring_uplift_factor]);

  // Weekly aggregated waste & demand data
  const weeklyTrendData = useMemo(() => {
    const valid = records
      .filter(
        (r) =>
          (selectedItemId === 'ALL' || r.item_id === selectedItemId) &&
          (config.exclude_closure_days ? r.day_type !== 'Closure' : true)
      )
      .sort((a, b) => a.service_date.localeCompare(b.service_date));

    const uniqueDates = Array.from(new Set(valid.map((r) => r.service_date))).sort();
    const weekBuckets = new Map<
      string,
      { shortDate: string; prepared: number; sold: number; leftover: number; uncensored: number; dates: Set<string> }
    >();

    uniqueDates.forEach((d, idx) => {
      const weekNum = Math.floor(idx / 7) + 1;
      const key = `Week ${weekNum}`;
      if (!weekBuckets.has(key)) {
        weekBuckets.set(key, {
          shortDate: key,
          prepared: 0,
          sold: 0,
          leftover: 0,
          uncensored: 0,
          dates: new Set(),
        });
      }
      weekBuckets.get(key)!.dates.add(d);
    });

    valid.forEach((rec) => {
      for (const bucket of weekBuckets.values()) {
        if (bucket.dates.has(rec.service_date)) {
          bucket.prepared += rec.units_prepared;
          bucket.sold += rec.units_sold;
          bucket.leftover += rec.leftover_units;
          bucket.uncensored += estimateUncensoredDemand(rec, config.censoring_uplift_factor);
        }
      }
    });

    return Array.from(weekBuckets.values()).map(({ shortDate, prepared, sold, leftover, uncensored }) => ({
      shortDate,
      prepared,
      sold,
      leftover,
      uncensored,
    }));
  }, [records, selectedItemId, config.exclude_closure_days, config.censoring_uplift_factor]);

  // Pie / Donut data: Sold vs Leftover vs Censored Unmet
  const allocationPieData = useMemo(
    () => [
      { name: 'Sold Food', value: kpis.sold, color: '#10B981' },
      { name: 'Leftover Waste', value: kpis.leftover, color: '#F59E0B' },
      {
        name: 'Est. Unmet (Censored)',
        value: kpis.unmetCensoredUnits,
        color: '#0B1F2A',
      },
    ],
    [kpis]
  );

  // Meal slot breakdown bar data
  const slotData = useMemo(() => {
    const slots = ['Breakfast', 'Lunch', 'Snacks'] as const;
    return slots.map((slot) => {
      const slotRecs = filteredRecords.filter((r) => r.meal_slot === slot);
      const prepared = slotRecs.reduce((s, r) => s + r.units_prepared, 0);
      const sold = slotRecs.reduce((s, r) => s + r.units_sold, 0);
      const leftover = slotRecs.reduce((s, r) => s + r.leftover_units, 0);
      return { slot, prepared, sold, leftover };
    });
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      {/* Transparency & Safety Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-emerald-50 p-2 text-[#10B981]">
            <Info className="h-4.5 w-4.5" />
          </div>
          <div className="text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-[#0B1F2A]">
              Dataset & Safety Disclosure (SRS Sec. 04–05):
            </span>{' '}
            Metrics combine <span className="font-medium text-slate-800">28-day synthetic canteen log</span>{' '}
            with{' '}
            <span className="font-semibold text-emerald-700">
              2-day observed spot counts (Dec 12–13)
            </span>
            . Prep quantities enforce NFR-01 shelf-life batch limits.{' '}
            <span className="font-medium text-slate-800">
              No automated food-safety judgments are made.
            </span>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter by food item"
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
          >
            <option value="ALL">All Menu Items ({menuItems.length})</option>
            {menuItems.map((m) => (
              <option key={m.item_id} value={m.item_id}>
                {m.name} ({m.meal_slot})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5 text-xs">
            {([7, 14, 30] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setDateWindow(w)}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  dateWindow === w
                    ? 'bg-[#0B1F2A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F2A]'
                }`}
              >
                {w}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Prepared Food
            </span>
            <div className="rounded-xl bg-[#0B1F2A]/5 p-2.5 text-[#0B1F2A]">
              <ChefHat className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-[#0B1F2A] tabular-nums">
              {kpis.prepared.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-500">units ({dateWindow}d)</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>FR-01 Mismatches:</span>
            <span
              className={`font-semibold ${
                kpis.mismatchCount === 0 ? 'text-[#10B981]' : 'text-[#F59E0B]'
              }`}
            >
              {kpis.mismatchCount === 0 ? 'All Reconciled' : `${kpis.mismatchCount} Flagged`}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Sold Food
            </span>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-[#10B981]">
              <PackageCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-[#0B1F2A] tabular-nums">
              {kpis.sold.toLocaleString()}
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
              {kpis.sellThroughPct}% sell-through
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Censored Stock-Out Days:</span>
            <span className="font-semibold text-[#F59E0B] tabular-nums">
              {kpis.censoredCount} events
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Leftover Food
            </span>
            <div className="rounded-xl bg-amber-50 p-2.5 text-[#F59E0B]">
              <Utensils className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-[#0B1F2A] tabular-nums">
              {kpis.leftover.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-500">units discarded</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Direct Waste Cost:</span>
            <span className="font-mono font-semibold text-[#0B1F2A] tabular-nums">
              ₹{kpis.wasteCost.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Food Waste Percentage
            </span>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-[#10B981]">
              <TrendingDown className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-[#0B1F2A] tabular-nums">
              {kpis.wastePct}%
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                kpis.wastePct <= 8
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {kpis.wastePct <= 8 ? 'Within Target (<8%)' : 'Above 8% Target'}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Est. Lost-Sales Penalty:</span>
            <span className="font-mono font-semibold text-amber-700 tabular-nums">
              ₹{kpis.lostSalesCost.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Daily Prepared vs Sold & Uncensored Trend */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                {trendGranularity === 'daily'
                  ? 'Daily Prepared, Sold & Uncensored Demand'
                  : 'Weekly Food Waste & Demand Trend'}
              </h2>
              <p className="text-xs text-slate-500">
                Tracks prepared ceiling vs observed sales and inferred demand on stock-out days
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTrendGranularity('daily')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    trendGranularity === 'daily'
                      ? 'bg-[#0B1F2A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F2A]'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setTrendGranularity('weekly')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    trendGranularity === 'weekly'
                      ? 'bg-[#0B1F2A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F2A]'
                  }`}
                >
                  Weekly
                </button>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                {config.exclude_closure_days ? 'Closure Days Excluded (NFR-03)' : 'All Days Included'}
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trendGranularity === 'daily' ? dailyTrendData : weeklyTrendData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1F2A',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="sold"
                  name="Sold Units"
                  fill="#10B981"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                />
                <Bar
                  dataKey="leftover"
                  name="Leftover Waste"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                />
                <Line
                  type="monotone"
                  dataKey="uncensored"
                  name="Uncensored Demand Est."
                  stroke="#0B1F2A"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: '#0B1F2A' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Allocation Pie Chart + Slot Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0B1F2A]">
                  Demand & Waste Split
                </h2>
                <p className="text-xs text-slate-500">Sold vs leftover vs unmet stock-outs</p>
              </div>
              <PieChartIcon className="h-4.5 w-4.5 text-slate-400" />
            </div>

            <div className="h-52 w-full mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {allocationPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1F2A',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            {allocationPieData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-600">{item.name}</span>
                </div>
                <span className="font-mono font-semibold text-[#0B1F2A] tabular-nums">
                  {item.value.toLocaleString()} u
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Meal Slot Performance + System Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Meal Slot Bar Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Meal Slot Demand Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Breakfast, Lunch & Evening Snacks performance ({dateWindow}D)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('forecasting')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:text-emerald-700"
            >
              View Forecasts <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slotData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="slot" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1F2A',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="prepared" name="Prepared" fill="#0B1F2A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sold" name="Sold" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="leftover" name="Leftover" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Active Alerts & Stock-Out Detection */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Stock-Out & Governance Alerts
              </h2>
              <p className="text-xs text-slate-500">
                Real-time flags for censoring, FR-01 mismatches, NFR-01 caps & low stock
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
              {alerts.filter((a) => a.severity !== 'info').length} Alerts · {alerts.length} Total
            </span>
          </div>

          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {alerts.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                No active stock-out, reconciliation, or inventory anomalies detected.
              </div>
            ) : (
              alerts.map((alert) => {
                const isCrit = alert.severity === 'critical';
                const isWarn = alert.severity === 'warning';
                return (
                  <div
                    key={alert.id}
                    className={`rounded-xl border p-3 text-xs transition ${
                      isCrit
                        ? 'border-amber-300 bg-amber-50/90'
                        : isWarn
                          ? 'border-amber-200 bg-amber-50/50'
                          : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-[#0B1F2A]">
                        {isCrit ? (
                          <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                        ) : isWarn ? (
                          <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                        ) : (
                          <Info className="h-4 w-4 shrink-0 text-[#10B981]" />
                        )}
                        <span>{alert.title}</span>
                      </div>
                      <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                        {alert.category}
                      </span>
                    </div>
                    <p className="mt-1 pl-6 text-slate-600 leading-relaxed">{alert.detail}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Next Service Prep Snapshot */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Next-Service Prep Plan ({config.target_date})
            </h2>
            <p className="text-xs text-slate-500">
              Recommended prep quantities under {config.selected_policy} policy with per-item P10–P90 demand uncertainty
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('forecasting')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F2A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#132F3F]"
          >
            Adjust Overrides & Events <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Item</th>
                <th className="py-2.5 pr-4">Slot</th>
                <th className="py-2.5 pr-4 text-right">Baseline</th>
                <th className="py-2.5 pr-4 text-right">ML Forecast (P50)</th>
                <th className="py-2.5 pr-4 text-right">Uncertainty (P10–P90)</th>
                <th className="py-2.5 pr-4 text-right">Plan Prep Qty</th>
                <th className="py-2.5 text-right">Est. Waste / Stockout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecasts.map((f) => (
                <tr key={f.item.item_id} className="hover:bg-slate-50/80">
                  <td className="py-3 pr-4 font-semibold text-[#0B1F2A]">
                    {f.item.name}
                    {f.censoring_rate > 0.2 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Censored {Math.round(f.censoring_rate * 100)}%
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{f.item.meal_slot}</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-500 tabular-nums">
                    {f.baseline_forecast}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono font-semibold text-[#0B1F2A] tabular-nums">
                    {f.candidate_forecast}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-600 tabular-nums">
                    {f.p10} – {f.p90}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-mono font-bold text-emerald-700 tabular-nums">
                      {f.effective_qty}
                      {f.has_override && <span className="text-[10px] text-amber-600">*OVR</span>}
                    </span>
                  </td>
                  <td className="py-3 text-right font-mono text-slate-600 tabular-nums">
                    ₹{f.active_evaluation.waste_cost} /{' '}
                    <span className="text-amber-700">
                      {(f.active_evaluation.stockout_probability * 100).toFixed(0)}% risk
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
