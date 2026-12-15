export type MealSlot = 'Breakfast' | 'Lunch' | 'Snacks';

export type PriceBand = 'Budget' | 'Standard' | 'Premium';

export type DayType = 'Regular' | 'Weekend' | 'Exam' | 'Holiday' | 'Closure';

export type WeatherCondition = 'Clear' | 'Rainy' | 'Hot' | 'Pleasant';

export type EventFlag = 'None' | 'TechFest' | 'SportsMeet' | 'GuestLecture' | 'ExamPrep';

export type DataSourceType = 'Synthetic' | 'ObservedSpotCount';

export type PolicyId = 'Conservative' | 'Balanced' | 'HighService';

export interface MenuItem {
  item_id: string;
  name: string;
  category: 'Hot Meal' | 'Perishable Bowl' | 'Snack & Beverage';
  meal_slot: MealSlot;
  price_band: PriceBand;
  unit_cost: number; // ₹ cost per prepared unit
  selling_price: number; // ₹ selling price per unit
  shortage_penalty: number; // ₹ goodwill / lost-margin penalty per unmet unit
  shelf_life_hours: number; // NFR-01 food-safety / stock-life constraint
  max_safe_batch: number; // NFR-01 max safe units per slot holding capacity
  current_stock_units: number; // Available raw-ingredient equivalent portions
  reorder_threshold: number;
  perishability_tier: 'High' | 'Medium' | 'Low';
}

export interface DailyServiceRecord {
  id: string;
  service_date: string; // YYYY-MM-DD
  meal_slot: MealSlot;
  item_id: string;
  units_prepared: number;
  units_sold: number;
  leftover_units: number;
  documented_disposal: number;
  disposal_note?: string;
  price_band: PriceBand;
  event_flag: EventFlag;
  day_type: DayType;
  weather: WeatherCondition;
  data_source: DataSourceType;
  stock_out_time?: string; // e.g. '12:50' when sold out early
  is_surprise_day?: boolean;
  surprise_note?: string;
}

export interface PlannedEvent {
  id: string;
  title: string;
  event_date: string;
  event_flag: Exclude<EventFlag, 'None'>;
  expected_boost_pct: number;
  status: 'Active' | 'Cancelled';
  affected_slots: MealSlot[];
  notes: string;
}

export interface ForecastConfig {
  target_date: string;
  day_type: DayType;
  weather: WeatherCondition;
  shortage_penalty_multiplier: number; // 0.5 to 2.5 (AT-03)
  selected_policy: PolicyId;
  planning_horizon_days: number; // NFR-02 explicit time horizon
  censoring_uplift_factor: number; // FR-03 default uplift for stock-out censoring
  exclude_closure_days: boolean; // NFR-03 toggle for closure correction verification
}

export interface ManagerOverride {
  item_id: string;
  override_qty: number;
  reason: string;
  updated_at: string;
}

export interface ReconciliationResult {
  isValid: boolean;
  discrepancy: number; // prepared - (sold + leftover + documented_disposal)
  status: 'Reconciled' | 'Documented Disposal' | 'Mismatch';
}

export interface PolicyEvaluation {
  policy: PolicyId;
  label: string;
  description: string;
  recommended_qty: number;
  safety_capped: boolean;
  expected_sold: number;
  expected_leftover: number;
  expected_unmet: number;
  waste_cost: number;
  lost_sales_cost: number;
  total_expected_cost: number;
  stockout_probability: number;
  service_level: number;
}

export interface ItemForecast {
  item: MenuItem;
  baseline_forecast: number; // Naive seasonal/rolling observed average
  candidate_forecast: number; // Censoring-aware multi-factor ML forecast
  uncensored_avg: number;
  observed_avg: number;
  censoring_rate: number; // Fraction of recent days with stock-out censoring
  censored_days_count: number;
  std_dev: number;
  p10: number;
  p50: number;
  p90: number;
  critical_fractile: number;
  recommended_qty: number; // Based on selected_policy + NFR-01 cap
  effective_qty: number; // Manager override if present, else recommended_qty
  has_override: boolean;
  override?: ManagerOverride;
  safety_capped: boolean;
  stock_insufficient: boolean;
  policy_breakdown: Record<PolicyId, PolicyEvaluation>;
  active_evaluation: PolicyEvaluation; // Evaluated at effective_qty
  factor_multipliers: {
    day_type: number;
    event: number;
    weather: number;
  };
}

export interface BacktestMetrics {
  baseline_mae: number;
  candidate_mae: number;
  baseline_rmse: number;
  candidate_rmse: number;
  baseline_wape: number;
  candidate_wape: number;
  sample_count: number;
  top_errors: Array<{
    service_date: string;
    item_name: string;
    actual_demand: number;
    baseline_pred: number;
    candidate_pred: number;
    abs_error: number;
    note: string;
  }>;
}

export type AlertSeverity = 'warning' | 'critical' | 'info';

export interface SystemAlert {
  id: string;
  severity: AlertSeverity;
  category: 'Stock-Out Censoring' | 'Reconciliation (FR-01)' | 'Shelf-Life (NFR-01)' | 'Inventory Stock' | 'Surprise Day';
  title: string;
  detail: string;
  item_id?: string;
  service_date?: string;
}
