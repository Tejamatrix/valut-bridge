import React from 'react';
import { 
  DollarSign, 
  Clock, 
  Layers, 
  ShieldAlert, 
  Target, 
  Server, 
  Cpu, 
  Sparkles,
  Users,
  ChevronDown
} from 'lucide-react';
import { 
  BusinessInputs, 
  IndustryType, 
  DeploymentModel, 
  RiskProfile, 
  TargetMarket 
} from '../types';
import { INDUSTRY_BENCHMARKS, DEPLOYMENT_BENCHMARKS, TARGET_MARKET_BENCHMARKS } from '../constants/industries';

interface ControlPanelProps {
  inputs: BusinessInputs;
  onChange: (updated: Partial<BusinessInputs>) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ inputs, onChange }) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${currencySymbol}${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${currencySymbol}${(num / 1000).toFixed(0)}k`;
    return `${currencySymbol}${num}`;
  };

  return (
    <div className="bg-[#0f172a]/80 backdrop-blur-md border border-slate-800 rounded-2xl p-5 shadow-xl text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-5">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Parametric Business Controls
            </h2>
            <p className="text-xs text-slate-400">
              Dynamically scales organogram, compute cluster, capital allocation & milestones
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-xs text-slate-400">Venture Entity:</span>
          <input
            type="text"
            value={inputs.companyName}
            onChange={(e) => onChange({ companyName: e.target.value })}
            className="block text-sm font-semibold bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-slate-100 focus:outline-none focus:border-indigo-500 text-right"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        
        {/* 1. Total Capital Budget */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-4">
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              Total Capital Budget
            </label>
            <span className="text-base font-black text-emerald-400 font-mono">
              {formatNumber(inputs.budget)}
            </span>
          </div>
          
          <input
            type="range"
            min={100000}
            max={25000000}
            step={50000}
            value={inputs.budget}
            onChange={(e) => onChange({ budget: Number(e.target.value) })}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500 mb-2"
          />

          <div className="flex justify-between text-[11px] text-slate-500 mb-3 font-mono">
            <span>$100k</span>
            <span>$5M</span>
            <span>$15M</span>
            <span>$25M+</span>
          </div>

          <div className="flex gap-1.5 flex-wrap">
            {[500000, 1500000, 5000000, 10000000].map(val => (
              <button
                key={val}
                type="button"
                onClick={() => onChange({ budget: val })}
                className={`text-[11px] px-2 py-0.5 rounded border transition font-mono ${
                  inputs.budget === val 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' 
                    : 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200'
                }`}
              >
                {formatNumber(val)}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Timeline Months */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-4">
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              Runway / Timeline
            </label>
            <span className="text-base font-black text-cyan-400 font-mono">
              {inputs.timelineMonths} <span className="text-xs font-medium text-slate-400">Months</span>
            </span>
          </div>

          <input
            type="range"
            min={3}
            max={60}
            step={1}
            value={inputs.timelineMonths}
            onChange={(e) => onChange({ timelineMonths: Number(e.target.value) })}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 mb-2"
          />

          <div className="flex justify-between text-[11px] text-slate-500 mb-3 font-mono">
            <span>3m (MVP)</span>
            <span>12m</span>
            <span>24m</span>
            <span>60m (Scale)</span>
          </div>

          <div className="flex gap-1.5 flex-wrap">
            {[6, 12, 18, 24, 36].map(m => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ timelineMonths: m })}
                className={`text-[11px] px-2 py-0.5 rounded border transition font-mono ${
                  inputs.timelineMonths === m 
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50' 
                    : 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        {/* 3. Industry Vertical & Domain */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-4">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            Industry & ML Domain
          </label>
          <div className="relative">
            <select
              value={inputs.industry}
              onChange={(e) => onChange({ industry: e.target.value as IndustryType })}
              className="w-full appearance-none bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:border-indigo-500"
            >
              {Object.values(INDUSTRY_BENCHMARKS).map(ind => (
                <option key={ind.id} value={ind.id}>
                  {ind.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>
          <p className="text-[11px] text-slate-400 mt-2 line-clamp-2">
            {INDUSTRY_BENCHMARKS[inputs.industry].description}
          </p>
        </div>

        {/* 4. Deployment & Infrastructure Architecture */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-4">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-2">
            <Server className="w-4 h-4 text-purple-400" />
            Deployment Architecture
          </label>
          <div className="relative">
            <select
              value={inputs.deploymentModel}
              onChange={(e) => onChange({ deploymentModel: e.target.value as DeploymentModel })}
              className="w-full appearance-none bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:border-purple-500"
            >
              {Object.entries(DEPLOYMENT_BENCHMARKS).map(([key, val]) => (
                <option key={key} value={key}>
                  {val.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>
          <p className="text-[11px] text-slate-400 mt-2 line-clamp-2">
            {DEPLOYMENT_BENCHMARKS[inputs.deploymentModel].notes}
          </p>
        </div>

      </div>

      {/* Secondary Parameters Strip */}
      <div className="mt-4 pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        
        {/* Target Market ICP */}
        <div>
          <label className="text-slate-400 font-medium mb-1.5 flex items-center gap-1">
            <Target className="w-3.5 h-3.5 text-amber-400" />
            Target Customer Tier
          </label>
          <select
            value={inputs.targetMarket}
            onChange={(e) => onChange({ targetMarket: e.target.value as TargetMarket })}
            className="w-full bg-slate-800/90 border border-slate-700 text-slate-200 rounded px-2.5 py-1.5 focus:outline-none"
          >
            {Object.entries(TARGET_MARKET_BENCHMARKS).map(([key, val]) => (
              <option key={key} value={key}>
                {val.name}
              </option>
            ))}
          </select>
        </div>

        {/* Risk Profile */}
        <div>
          <label className="text-slate-400 font-medium mb-1.5 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            Strategic Risk Appetite
          </label>
          <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded border border-slate-800">
            {(['conservative', 'balanced', 'aggressive'] as RiskProfile[]).map(r => (
              <button
                key={r}
                type="button"
                onClick={() => onChange({ riskProfile: r })}
                className={`py-1 text-[11px] font-semibold rounded capitalize transition ${
                  inputs.riskProfile === r
                    ? r === 'aggressive' 
                      ? 'bg-rose-600/80 text-white shadow-sm'
                      : r === 'conservative'
                      ? 'bg-blue-600/80 text-white shadow-sm'
                      : 'bg-indigo-600/80 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Expected Scale / Workload */}
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-slate-400 font-medium flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              Workload / User Scale
            </label>
            <span className="font-mono text-emerald-400 font-bold">
              {inputs.expectedUserBase.toLocaleString()} seats
            </span>
          </div>
          <input
            type="range"
            min={100}
            max={50000}
            step={500}
            value={inputs.expectedUserBase}
            onChange={(e) => onChange({ expectedUserBase: Number(e.target.value) })}
            className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-emerald-500"
          />
        </div>

        {/* Proprietary Foundation Model Toggle */}
        <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded p-2.5">
          <div>
            <span className="font-medium text-slate-200 block">Proprietary Pre-training</span>
            <span className="text-[11px] text-slate-400">Train own weights vs Open-source LoRA</span>
          </div>
          <input
            type="checkbox"
            checked={inputs.useProprietaryModel}
            onChange={(e) => onChange({ useProprietaryModel: e.target.checked })}
            className="w-4 h-4 text-indigo-600 bg-slate-800 border-slate-700 rounded focus:ring-indigo-500 accent-indigo-500 cursor-pointer"
          />
        </div>

      </div>
    </div>
  );
};
