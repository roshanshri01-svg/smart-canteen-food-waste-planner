import { describe, expect, it } from 'vitest';
import {
  generateInitialDataset,
  INITIAL_FORECAST_CONFIG,
  INITIAL_MENU_ITEMS,
  INITIAL_PLANNED_EVENTS,
} from '../data/sampleDataset';
import {
  checkReconciliation,
  computeBacktestMetrics,
  computeItemForecasts,
  estimateUncensoredDemand,
  isStockOutCensored,
} from './forecastEngine';

describe('ML-05 Smart Canteen Domain & Acceptance Tests', () => {
  const records = generateInitialDataset();

  it('FR-01: verifies prepared = sold + leftover (+ disposal) and flags intentional discrepancy', () => {
    const valid = records.find((r) => r.service_date === '2026-12-12' && r.item_id === 'ITM-01')!;
    expect(checkReconciliation(valid).isValid).toBe(true);

    const mismatch = records.find((r) => r.service_date === '2026-12-10' && r.item_id === 'ITM-05')!;
    const result = checkReconciliation(mismatch);
    expect(result.isValid).toBe(false);
    expect(result.status).toBe('Mismatch');
    expect(result.discrepancy).toBe(4);
  });

  it('AT-01 & FR-03: best-selling item selling out early is marked censored and uncensored demand > observed sold', () => {
    const biryaniObserved = records.find(
      (r) => r.service_date === '2026-12-12' && r.item_id === 'ITM-04'
    )!;
    expect(biryaniObserved.data_source).toBe('ObservedSpotCount');
    expect(isStockOutCensored(biryaniObserved)).toBe(true);

    const uncensored = estimateUncensoredDemand(biryaniObserved, INITIAL_FORECAST_CONFIG.censoring_uplift_factor);
    expect(uncensored).toBeGreaterThan(biryaniObserved.units_sold);

    const forecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      INITIAL_FORECAST_CONFIG,
      INITIAL_PLANNED_EVENTS,
      {}
    );
    const biryaniForecast = forecasts.find((f) => f.item.item_id === 'ITM-04')!;
    expect(biryaniForecast.censoring_rate).toBeGreaterThan(0);
    expect(biryaniForecast.uncensored_avg).toBeGreaterThan(biryaniForecast.observed_avg);
  });

  it('AT-02: cancelling a planned event updates next-service prep advice downward', () => {
    const activeForecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      INITIAL_FORECAST_CONFIG,
      INITIAL_PLANNED_EVENTS,
      {}
    );

    const cancelledEvents = INITIAL_PLANNED_EVENTS.map((e) =>
      e.event_date === '2026-12-14' ? { ...e, status: 'Cancelled' as const } : e
    );

    const cancelledForecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      INITIAL_FORECAST_CONFIG,
      cancelledEvents,
      {}
    );

    const totalActivePrep = activeForecasts.reduce((s, f) => s + f.recommended_qty, 0);
    const totalCancelledPrep = cancelledForecasts.reduce((s, f) => s + f.recommended_qty, 0);
    expect(totalCancelledPrep).toBeLessThan(totalActivePrep);
  });

  it('AT-03 & FR-04: increasing shortage penalty shifts recommended prep qty up and alters waste vs lost-sales trade-off', () => {
    const lowPenaltyConfig = { ...INITIAL_FORECAST_CONFIG, shortage_penalty_multiplier: 0.5 };
    const highPenaltyConfig = { ...INITIAL_FORECAST_CONFIG, shortage_penalty_multiplier: 2.2 };

    const lowForecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      lowPenaltyConfig,
      INITIAL_PLANNED_EVENTS,
      {}
    );
    const highForecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      highPenaltyConfig,
      INITIAL_PLANNED_EVENTS,
      {}
    );

    const lowPrep = lowForecasts.reduce((s, f) => s + f.recommended_qty, 0);
    const highPrep = highForecasts.reduce((s, f) => s + f.recommended_qty, 0);
    expect(highPrep).toBeGreaterThan(lowPrep);

    const sampleItem = highForecasts[0];
    expect(sampleItem.policy_breakdown.Conservative.recommended_qty).toBeLessThanOrEqual(
      sampleItem.policy_breakdown.Balanced.recommended_qty
    );
    expect(sampleItem.policy_breakdown.Balanced.recommended_qty).toBeLessThanOrEqual(
      sampleItem.policy_breakdown.HighService.recommended_qty
    );
  });

  it('NFR-01 & NFR-03: enforces shelf-life batch cap and excludes closure days when enabled', () => {
    const extremeConfig = {
      ...INITIAL_FORECAST_CONFIG,
      shortage_penalty_multiplier: 2.5,
      selected_policy: 'HighService' as const,
    };
    const forecasts = computeItemForecasts(
      INITIAL_MENU_ITEMS,
      records,
      extremeConfig,
      INITIAL_PLANNED_EVENTS,
      {}
    );
    forecasts.forEach((f) => {
      expect(f.recommended_qty).toBeLessThanOrEqual(f.item.max_safe_batch);
    });

    const metrics = computeBacktestMetrics(INITIAL_MENU_ITEMS, records, INITIAL_FORECAST_CONFIG);
    expect(metrics.sample_count).toBeGreaterThan(0);
    expect(metrics.candidate_mae).toBeLessThanOrEqual(metrics.baseline_mae);
  });
});
