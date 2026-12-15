import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ClipboardList,
  Database,
  FileCheck2,
  Leaf,
  Menu,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useCanteen } from '../context/useCanteen';

export type NavTab =
  | 'overview'
  | 'food'
  | 'forecasting'
  | 'simulator'
  | 'inventory'
  | 'reports';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    label: 'Dashboard',
    subtitle: 'KPIs, Waste Trends & Alerts',
    icon: BarChart3,
  },
  {
    id: 'food',
    label: 'Food Management',
    subtitle: 'Add, Edit & Delete Menu',
    icon: UtensilsCrossed,
  },
  {
    id: 'forecasting',
    label: 'Demand & Overrides',
    subtitle: 'Forecasting & Manual Qty',
    icon: CalendarClock,
  },
  {
    id: 'simulator',
    label: 'Cost & Waste Lab',
    subtitle: 'Waste Cost & Lost Sales',
    icon: SlidersHorizontal,
  },
  {
    id: 'inventory',
    label: 'Inventory & Alerts',
    subtitle: 'Stock, Shortages & Logs',
    icon: ClipboardList,
  },
  {
    id: 'reports',
    label: 'Reports & Tests',
    subtitle: 'Analytics, CSV/JSON & Tests',
    icon: FileCheck2,
  },
];

export const Layout: React.FC<LayoutProps> = ({ activeTab, onSelectTab, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { alerts, config, plannedEvents, records, resetDemoData } = useCanteen();

  const criticalOrWarnCount = alerts.filter(
    (a) => a.severity === 'critical' || a.severity === 'warning'
  ).length;
  const activeEventsCount = plannedEvents.filter(
    (e) => e.event_date === config.target_date && e.status === 'Active'
  ).length;

  const observedCount = records.filter((r) => r.data_source === 'ObservedSpotCount').length;
  const syntheticCount = records.length - observedCount;

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab)!;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1F2A] text-white">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#10B981] text-[#0B1F2A] shadow-sm">
            <Leaf className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">
              Smart Canteen
            </div>
            <div className="text-[11px] font-medium text-emerald-400">
              Waste Planner · ML-05
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 px-3 py-5" aria-label="Main navigation">
        <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Analytics Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all duration-150 ${
                isActive
                  ? 'bg-[#10B981] text-[#0B1F2A] shadow-sm'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4.5 w-4.5 shrink-0 ${
                  isActive ? 'text-[#0B1F2A]' : 'text-slate-400 group-hover:text-emerald-400'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{item.label}</span>
                  {item.id === 'overview' && criticalOrWarnCount > 0 && (
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#0B1F2A]/15 text-[#0B1F2A]'
                          : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                      }`}
                    >
                      {criticalOrWarnCount}
                    </span>
                  )}
                </div>
                <div
                  className={`truncate text-[11px] ${
                    isActive ? 'text-[#0B1F2A]/80' : 'text-slate-400'
                  }`}
                >
                  {item.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Provenance & Reset Footer */}
      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="rounded-xl bg-white/5 p-3 text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-200">
            <Database className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Dataset Provenance</span>
          </div>
          <div className="mt-2 space-y-1 text-[11px] text-slate-400">
            <div className="flex justify-between">
              <span>Synthetic Log (4w)</span>
              <span className="font-mono text-slate-200 tabular-nums">{syntheticCount} rows</span>
            </div>
            <div className="flex justify-between">
              <span>Observed Spot (2d)</span>
              <span className="font-mono text-emerald-400 tabular-nums">
                {observedCount} rows
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={resetDemoData}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Baseline Dataset
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0B1F2A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1F2A]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm print:static">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-[#0B1F2A] sm:text-xl">
                  {currentNav.label}
                </h1>
                <p className="text-xs text-slate-500">{currentNav.subtitle}</p>
              </div>
            </div>

            {/* Status Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                <span>NFR-01 Shelf-Life Guard</span>
              </div>

              <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                <span>Next Service:</span>
                <span className="font-mono font-semibold text-[#0B1F2A]">
                  {config.target_date}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-emerald-700 font-semibold">{config.selected_policy}</span>
                {activeEventsCount > 0 && (
                  <span className="ml-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Event Active
                  </span>
                )}
              </div>

              {criticalOrWarnCount > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectTab('overview')}
                  className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                  <span>{criticalOrWarnCount} Alerts</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
};
