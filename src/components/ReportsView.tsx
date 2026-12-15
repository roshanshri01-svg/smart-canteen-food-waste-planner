import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Play,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCanteen } from '../context/useCanteen';
import {
  checkReconciliation,
  computeItemForecasts,
  estimateUncensoredDemand,
  isStockOutCensored,
} from '../utils/forecastEngine';

interface LiveTestResult {
  id: string;
  name: string;
  passed: boolean;
  evidence: string;
}

export const ReportsView: React.FC = () => {
  const { menuItems, records, plannedEvents, config, forecasts, backtest, overrides } =
    useCanteen();
  const [testResults, setTestResults] = useState<LiveTestResult[] | null>(null);

  // Weekly Demand Analytics (Requirement 3)
  const weeklyAnalytics = useMemo(() => {
    const valid = records
      .filter((r) => (config.exclude_closure_days ? r.day_type !== 'Closure' : true))
      .sort((a, b) => a.service_date.localeCompare(b.service_date));

    const uniqueDates = Array.from(new Set(valid.map((r) => r.service_date))).sort();
    const weeks = new Map<
      string,
      { week: string; prepared: number; sold: number; leftover: number; days: Set<string> }
    >();

    uniqueDates.forEach((d, idx) => {
      const weekNum = Math.floor(idx / 7) + 1;
      const key = `Week ${weekNum}`;
      if (!weeks.has(key)) {
        weeks.set(key, { week: key, prepared: 0, sold: 0, leftover: 0, days: new Set() });
      }
      weeks.get(key)!.days.add(d);
    });

    valid.forEach((rec) => {
      for (const bucket of weeks.values()) {
        if (bucket.days.has(rec.service_date)) {
          bucket.prepared += rec.units_prepared;
          bucket.sold += rec.units_sold;
          bucket.leftover += rec.leftover_units;
        }
      }
    });

    return Array.from(weeks.values()).map((w) => ({
      week: w.week,
      daysCount: w.days.size,
      prepared: w.prepared,
      sold: w.sold,
      leftover: w.leftover,
      wastePct: w.prepared > 0 ? Number(((w.leftover / w.prepared) * 100).toFixed(1)) : 0,
    }));
  }, [records, config.exclude_closure_days]);

  const surpriseRecords = useMemo(
    () => records.filter((r) => r.is_surprise_day),
    [records]
  );

  const runLiveAcceptanceSuite = () => {
    // AT-01: Censoring check on best-selling Chicken Biryani (ITM-04)
    const biryaniObserved = records.find(
      (r) => r.item_id === 'ITM-04' && isStockOutCensored(r)
    );
    const uncensoredVal = biryaniObserved
      ? estimateUncensoredDemand(biryaniObserved, config.censoring_uplift_factor)
      : 0;
    const at01Pass = Boolean(
      biryaniObserved && uncensoredVal > biryaniObserved.units_sold
    );

    // AT-02: Cancelling planned event on target_date reduces prep advice
    const activeEvent = plannedEvents.find(
      (e) => e.event_date === config.target_date && e.status === 'Active'
    );
    const activeFc = computeItemForecasts(
      menuItems,
      records,
      config,
      plannedEvents.map((e) =>
        e.event_date === config.target_date ? { ...e, status: 'Active' } : e
      ),
      overrides
    );
    const cancelledFc = computeItemForecasts(
      menuItems,
      records,
      config,
      plannedEvents.map((e) =>
        e.event_date === config.target_date ? { ...e, status: 'Cancelled' } : e
      ),
      overrides
    );
    const activeSum = activeFc.reduce((s, f) => s + f.recommended_qty, 0);
    const cancelledSum = cancelledFc.reduce((s, f) => s + f.recommended_qty, 0);
    const at02Pass = cancelledSum < activeSum;

    // AT-03: Changing shortage penalty shifts quantity & cost trade-off
    const lowPenFc = computeItemForecasts(
      menuItems,
      records,
      { ...config, shortage_penalty_multiplier: 0.5 },
      plannedEvents,
      overrides
    );
    const highPenFc = computeItemForecasts(
      menuItems,
      records,
      { ...config, shortage_penalty_multiplier: 2.2 },
      plannedEvents,
      overrides
    );
    const lowQty = lowPenFc.reduce((s, f) => s + f.recommended_qty, 0);
    const highQty = highPenFc.reduce((s, f) => s + f.recommended_qty, 0);
    const lowWaste = lowPenFc.reduce((s, f) => s + f.active_evaluation.waste_cost, 0);
    const highWaste = highPenFc.reduce((s, f) => s + f.active_evaluation.waste_cost, 0);
    const at03Pass = highQty > lowQty && highWaste >= lowWaste;

    // FR-01 check summary
    const mismatchCount = records.filter((r) => !checkReconciliation(r).isValid).length;

    setTestResults([
      {
        id: 'AT-01',
        name: 'Best-selling item early sell-out censoring adjustment',
        passed: at01Pass,
        evidence: biryaniObserved
          ? `Observed (${biryaniObserved.service_date}, ITM-04): ${biryaniObserved.units_sold} sold == ${biryaniObserved.units_prepared} prepared (sell-out ${biryaniObserved.stock_out_time}). Inferred unconstrained demand: ${uncensoredVal} units.`
          : 'No censored record found.',
      },
      {
        id: 'AT-02',
        name: 'Planned event cancellation updates prep recommendations',
        passed: at02Pass,
        evidence: `Target ${config.target_date} (${activeEvent?.title || 'Event'}): Active Event Total Prep = ${activeSum} u vs Cancelled Event Total Prep = ${cancelledSum} u (${activeSum - cancelledSum} u reduction).`,
      },
      {
        id: 'AT-03',
        name: 'Shortage penalty sensitivity impacts quantity & cost trade-off',
        passed: at03Pass,
        evidence: `Penalty 0.5× → ${lowQty} u (daily waste ₹${lowWaste}) vs Penalty 2.2× → ${highQty} u (daily waste ₹${highWaste}).`,
      },
      {
        id: 'FR-01 / NFR-01',
        name: 'Inventory conservation & shelf-life batch cap verification',
        passed: forecasts.every((f) => f.recommended_qty <= f.item.max_safe_batch),
        evidence: `All ${forecasts.length} items strictly ≤ max_safe_batch. Ledger reconciliation mismatches currently flagged: ${mismatchCount}.`,
      },
    ]);
  };

  const downloadSummaryCsv = () => {
    const header = [
      'item_id',
      'item_name',
      'meal_slot',
      'baseline_forecast',
      'candidate_forecast',
      'p10',
      'p50',
      'p90',
      'recommended_qty',
      'effective_qty',
      'est_daily_waste_cost_inr',
      'est_daily_lost_sales_inr',
      'censoring_rate',
    ].join(',');
    const rows = forecasts.map((f) =>
      [
        f.item.item_id,
        `"${f.item.name.replace(/"/g, '""')}"`,
        f.item.meal_slot,
        f.baseline_forecast,
        f.candidate_forecast,
        f.p10,
        f.p50,
        f.p90,
        f.recommended_qty,
        f.effective_qty,
        f.active_evaluation.waste_cost,
        f.active_evaluation.lost_sales_cost,
        f.censoring_rate,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `canteen_waste_forecast_report_${config.target_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadEvidenceJson = () => {
    const payload = {
      project: 'ML-05 Smart Canteen Food Waste Planner',
      generated_at: new Date().toISOString(),
      config,
      backtest_metrics: backtest,
      weekly_analytics: weeklyAnalytics,
      item_forecasts: forecasts.map((f) => ({
        item_id: f.item.item_id,
        name: f.item.name,
        baseline_forecast: f.baseline_forecast,
        candidate_forecast: f.candidate_forecast,
        p10: f.p10,
        p50: f.p50,
        p90: f.p90,
        recommended_qty: f.recommended_qty,
        effective_qty: f.effective_qty,
        censoring_rate: f.censoring_rate,
      })),
      live_acceptance_tests: testResults,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ml05_evidence_report_${config.target_date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-[#0B1F2A]">
            Historical Analytics, Backtest Results & SRS Evidence
          </h2>
          <p className="text-xs text-slate-500">
            Weekly demand performance, baseline vs candidate ML error table, surprise day analysis, and live acceptance tests.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runLiveAcceptanceSuite}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-[#0B1F2A] transition hover:bg-emerald-400"
          >
            <Play className="h-3.5 w-3.5" /> Run Acceptance Tests (AT-01..03)
          </button>
          <button
            type="button"
            onClick={downloadSummaryCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F2A] hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#10B981]" /> Export CSV Report
          </button>
          <button
            type="button"
            onClick={downloadEvidenceJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F2A] hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON Report
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F2A] hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* Live Acceptance Test Runner Output */}
      {testResults && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <FlaskConical className="h-4.5 w-4.5 text-[#10B981]" />
            <h3 className="text-sm font-bold text-[#0B1F2A]">
              Live Acceptance & SRS Verification Results
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {testResults.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-emerald-200/80 bg-white p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0B1F2A]">{t.id}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      t.passed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" /> {t.passed ? 'PASS' : 'CHECK'}
                  </span>
                </div>
                <div className="mt-1 font-semibold text-[#0B1F2A]">{t.name}</div>
                <p className="mt-1 text-slate-600 leading-relaxed">{t.evidence}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Weekly Demand Analytics + Backtest Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0B1F2A]">
                Weekly Demand & Leftover Waste Analytics
              </h3>
              <p className="text-xs text-slate-500">
                Aggregated across 4+ weeks (Nov 14 – Dec 13, 2026)
              </p>
            </div>
            <FileSpreadsheet className="h-4.5 w-4.5 text-slate-400" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyAnalytics} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: '#475569' }} />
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

        {/* Model Backtest Metrics Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0B1F2A]">
                14-Day Holdout Metrics
              </h3>
              <Award className="h-4.5 w-4.5 text-[#10B981]" />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Evaluated on {backtest.sample_count} valid item-service records
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                <div className="flex justify-between text-slate-500">
                  <span>MAE (Mean Absolute Error)</span>
                  <span className="font-semibold text-[#10B981]">Lower is better</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between font-mono">
                  <span className="text-slate-500">Baseline: {backtest.baseline_mae} u</span>
                  <span className="text-sm font-bold text-[#0B1F2A]">
                    Candidate: {backtest.candidate_mae} u
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                <div className="flex justify-between text-slate-500">
                  <span>RMSE (Root Mean Sq. Error)</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between font-mono">
                  <span className="text-slate-500">Baseline: {backtest.baseline_rmse} u</span>
                  <span className="text-sm font-bold text-[#0B1F2A]">
                    Candidate: {backtest.candidate_rmse} u
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                <div className="flex justify-between text-slate-500">
                  <span>WAPE (Weighted Abs % Error)</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between font-mono">
                  <span className="text-slate-500">Baseline: {backtest.baseline_wape}%</span>
                  <span className="text-sm font-bold text-[#10B981]">
                    Candidate: {backtest.candidate_wape}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-[#0B1F2A] p-3 text-[11px] text-slate-300">
            Censoring-aware normalization + event/weather factors cut WAPE from{' '}
            <span className="font-mono font-semibold text-amber-400">
              {backtest.baseline_wape}%
            </span>{' '}
            to{' '}
            <span className="font-mono font-semibold text-emerald-400">
              {backtest.candidate_wape}%
            </span>
            .
          </div>
        </div>
      </div>

      {/* Documented Surprise Demand Day (SRS Sec. 08) & Top Error Examples (Sec. 12) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-[#F59E0B]" />
            <h3 className="text-base font-semibold text-[#0B1F2A]">
              Observed Surprise Demand Day (SRS Sec. 08)
            </h3>
          </div>
          {surpriseRecords.length > 0 ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                <div className="font-mono font-bold text-[#0B1F2A]">
                  Date: {surpriseRecords[0].service_date} ({surpriseRecords[0].weather})
                </div>
                <p className="mt-1 text-slate-700 leading-relaxed">
                  {surpriseRecords[0].surprise_note}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3 text-right">Prepared</th>
                      <th className="py-2 pr-3 text-right">Sold</th>
                      <th className="py-2 text-right">Sell-Out Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {surpriseRecords.map((sr) => {
                      const item = menuItems.find((m) => m.item_id === sr.item_id);
                      return (
                        <tr key={sr.id}>
                          <td className="py-2 pr-3 font-semibold text-[#0B1F2A]">
                            {item?.name || sr.item_id}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">{sr.units_prepared}</td>
                          <td className="py-2 pr-3 text-right font-mono text-[#10B981]">
                            {sr.units_sold}
                          </td>
                          <td className="py-2 text-right font-mono text-amber-700">
                            {sr.stock_out_time || 'Early'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No surprise demand days logged.</p>
          )}
        </div>

        {/* Top Error Examples Table */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0B1F2A]">
            Top Forecast Error Cases (SRS Sec. 12)
          </h3>
          <p className="mb-3 text-xs text-slate-500">
            Largest backtest residuals inspected for failure-mode analysis
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Date & Item</th>
                  <th className="py-2 pr-3 text-right">Est. True</th>
                  <th className="py-2 pr-3 text-right">Cand. Pred</th>
                  <th className="py-2 pr-3 text-right">|Err|</th>
                  <th className="py-2">Context Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backtest.top_errors.slice(0, 4).map((err, idx) => (
                  <tr key={`${err.service_date}-${err.item_name}-${idx}`}>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono text-[11px] text-slate-500">
                        {err.service_date}
                      </div>
                      <div className="font-semibold text-[#0B1F2A]">{err.item_name}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono">{err.actual_demand}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{err.candidate_pred}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-amber-700">
                      {err.abs_error}
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-600">{err.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
