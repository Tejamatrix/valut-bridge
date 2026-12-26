import React from 'react';
import { 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle2, 
  Flame, 
  Calendar, 
  DollarSign, 
  PieChart, 
  ArrowUpRight,
  ShieldAlert,
  Zap,
  Award
} from 'lucide-react';
import { BusinessPlanEvaluation, BusinessInputs } from '../types';

interface ExecutiveDashboardProps {
  plan: BusinessPlanEvaluation;
  inputs: BusinessInputs;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({ plan, inputs }) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (n: number) => {
    if (n >= 1000000) return `${currencySymbol}${(n / 1000000).toFixed(2)}M`;
    if (n >= 1000) return `${currencySymbol}${(n / 1000).toFixed(0)}k`;
    return `${currencySymbol}${n}`;
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-emerald-400 border-emerald-500/50 bg-emerald-500/10';
    if (score >= 60) return 'text-amber-400 border-amber-500/50 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/50 bg-rose-500/10';
  };

  return (
    <div className="space-y-6">
      
      {/* Red Flags Alert Banner */}
      {plan.fatalRedFlags.length > 0 && (
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-2xl p-4 text-rose-200">
          <div className="flex items-center space-x-2.5 mb-2 font-bold text-sm text-rose-300">
            <ShieldAlert className="w-5 h-5 text-rose-400 animate-pulse" />
            <span>CRITICAL VENTURE VIABILITY CONSTRAINTS DETECTED ({plan.fatalRedFlags.length})</span>
          </div>
          <ul className="space-y-1.5 text-xs text-rose-300/90 pl-6 list-disc">
            {plan.fatalRedFlags.map((flag, idx) => (
              <li key={idx} className="leading-relaxed">{flag}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Top Level Metric Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Feasibility Score Card */}
        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex justify-between items-start mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Feasibility Score
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getScoreColor(plan.feasibilityScore)}`}>
              {plan.feasibilityScore >= 80 ? 'HIGH VIABILITY' : plan.feasibilityScore >= 60 ? 'MODERATE RISK' : 'CRITICAL DEFICIT'}
            </span>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-4xl font-extrabold font-mono text-white tracking-tight">
              {plan.feasibilityScore}
            </span>
            <span className="text-slate-500 text-sm font-mono">/ 100</span>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full mt-3 overflow-hidden">
            <div 
              className={`h-full transition-all duration-500 ${
                plan.feasibilityScore >= 80 
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400' 
                  : plan.feasibilityScore >= 60 
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400' 
                  : 'bg-gradient-to-r from-rose-500 to-red-400'
              }`}
              style={{ width: `${plan.feasibilityScore}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            AI Readiness: <strong className="text-slate-200">{plan.aiReadinessScore}%</strong>
          </p>
        </div>

        {/* Monthly Burn & Runway */}
        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex justify-between items-start mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Flame className="w-4 h-4 text-rose-400" />
              Monthly Burn & Runway
            </span>
            <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-950/60 border border-cyan-800/60 px-2 py-0.5 rounded">
              {plan.runwayMonths} Mo
            </span>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold font-mono text-white">
              {formatCurr(plan.burnRateMonthly)}
            </span>
            <span className="text-slate-500 text-xs">/ mo</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-3 flex items-center justify-between">
            <span>Breakeven Target:</span>
            <strong className="text-emerald-400 font-mono">
              {plan.breakevenMonth ? `Month ${plan.breakevenMonth}` : 'Post-Timeline (>60m)'}
            </strong>
          </p>
        </div>

        {/* Projected ARR & Margin */}
        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex justify-between items-start mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Target ARR Exit
            </span>
            <span className="text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded">
              +{plan.grossMarginProjected}% Margin
            </span>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold font-mono text-emerald-400">
              {formatCurr(plan.projectedArrEnd)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-3 flex items-center justify-between">
            <span>Monte Carlo Win Prob:</span>
            <strong className="text-indigo-400 font-mono">
              {plan.monteCarlo.probabilityOfProfitability}%
            </strong>
          </p>
        </div>

        {/* Unit Economics LTV/CAC */}
        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex justify-between items-start mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Award className="w-4 h-4 text-indigo-400" />
              LTV : CAC Ratio
            </span>
            <span className="text-[11px] font-mono font-bold text-indigo-400 bg-indigo-950/60 border border-indigo-800/60 px-2 py-0.5 rounded">
              {plan.ltvCacRatio}x
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <div>
              <span className="text-xs text-slate-400 block">LTV:</span>
              <span className="text-xl font-bold font-mono text-white">
                {formatCurr(plan.ltvProjected)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-400 block">CAC:</span>
              <span className="text-xl font-bold font-mono text-slate-300">
                {formatCurr(plan.cacProjected)}
              </span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-800 flex justify-between text-[11px] text-slate-400">
            <span>Benchmark:</span>
            <span className="text-slate-300 font-medium">&gt; 3.0x (Healthy SaaS)</span>
          </div>
        </div>

      </div>

      {/* Strategic Advisor Recommendations */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 shadow-md">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-indigo-400" />
          Autonomous Strategic Recommendations for {inputs.companyName}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {plan.strategicRecommendations.map((rec, i) => (
            <div key={i} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 text-xs text-slate-300 leading-relaxed">
              <div className="flex items-center gap-2 text-indigo-400 font-semibold mb-1">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                Action Directive 0{i + 1}
              </div>
              {rec}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
