import React, { useState } from 'react';
import { 
  Sliders, 
  Activity, 
  AlertTriangle, 
  ShieldCheck, 
  RefreshCw, 
  TrendingDown, 
  TrendingUp,
  DollarSign
} from 'lucide-react';
import { BusinessPlanEvaluation, BusinessInputs } from '../types';

interface ScenarioSimulatorProps {
  plan: BusinessPlanEvaluation;
  inputs: BusinessInputs;
}

export const ScenarioSimulator: React.FC<ScenarioSimulatorProps> = ({ plan, inputs }) => {
  const [gpuPriceShift, setGpuPriceShift] = useState<number>(0); // -30% to +100%
  const [salesCycleDelayMonths, setSalesCycleDelayMonths] = useState<number>(0); // 0 to 6 months
  const [churnIncreasePct, setChurnIncreasePct] = useState<number>(0); // 0 to 100%
  const [cacInflationPct, setCacInflationPct] = useState<number>(0); // 0 to 80%

  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  // Dynamic sensitivity calculation
  const additionalMonthlyInfraBurn = Math.round(plan.infra.monthlyGpuCost * (gpuPriceShift / 100));
  const newBurnRate = plan.burnRateMonthly + additionalMonthlyInfraBurn;
  const newRunway = newBurnRate > 0 ? Number((inputs.budget / newBurnRate).toFixed(1)) : 60;
  
  const runwayDelta = Number((newRunway - plan.runwayMonths).toFixed(1));
  
  const adjustedBreakeven = plan.breakevenMonth 
    ? plan.breakevenMonth + salesCycleDelayMonths + Math.round(gpuPriceShift > 40 ? 2 : 0)
    : null;

  const adjustedLtv = Math.round(plan.ltvProjected * (1 / (1 + (churnIncreasePct / 100))));
  const adjustedCac = Math.round(plan.cacProjected * (1 + (cacInflationPct / 100)));
  const adjustedLtvCac = adjustedCac > 0 ? Number((adjustedLtv / adjustedCac).toFixed(1)) : 1.0;

  let resilienceStatus = 'RESILIENT';
  let resilienceColor = 'text-emerald-400 bg-emerald-950/60 border-emerald-800';

  if (newRunway < 9 || adjustedLtvCac < 2.0) {
    resilienceStatus = 'CRITICALLY VULNERABLE';
    resilienceColor = 'text-rose-400 bg-rose-950/60 border-rose-800';
  } else if (newRunway < 14 || adjustedLtvCac < 3.0) {
    resilienceStatus = 'MODERATE EXPOSURE';
    resilienceColor = 'text-amber-400 bg-amber-950/60 border-amber-800';
  }

  const handleReset = () => {
    setGpuPriceShift(0);
    setSalesCycleDelayMonths(0);
    setChurnIncreasePct(0);
    setCacInflationPct(0);
  };

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            Venture Stress-Testing & What-If Sensitivity Simulator
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Test business resilience against macro GPU price shocks, enterprise sales delays & CAC inflation
          </p>
        </div>

        <button
          onClick={handleReset}
          className="px-3 py-1.5 text-xs text-slate-400 hover:text-white bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Stress Parameters</span>
        </button>
      </div>

      {/* Simulator Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* GPU Price Shift */}
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-semibold text-slate-300">GPU Cost Shift</label>
            <span className={`text-xs font-bold font-mono ${gpuPriceShift > 0 ? 'text-rose-400' : gpuPriceShift < 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
              {gpuPriceShift > 0 ? `+${gpuPriceShift}%` : `${gpuPriceShift}%`}
            </span>
          </div>
          <input
            type="range"
            min={-30}
            max={100}
            step={5}
            value={gpuPriceShift}
            onChange={(e) => setGpuPriceShift(Number(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>-30%</span>
            <span>0%</span>
            <span>+100%</span>
          </div>
        </div>

        {/* Sales Cycle Delay */}
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-semibold text-slate-300">Sales Cycle Lag</label>
            <span className="text-xs font-bold font-mono text-amber-400">
              +{salesCycleDelayMonths} Months
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={6}
            step={1}
            value={salesCycleDelayMonths}
            onChange={(e) => setSalesCycleDelayMonths(Number(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-amber-500"
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>0m (On-time)</span>
            <span>+3m</span>
            <span>+6m Delay</span>
          </div>
        </div>

        {/* Churn Rate Spike */}
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-semibold text-slate-300">Churn Rate Surge</label>
            <span className="text-xs font-bold font-mono text-purple-400">
              +{churnIncreasePct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={churnIncreasePct}
            onChange={(e) => setChurnIncreasePct(Number(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-purple-500"
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>Baseline</span>
            <span>+50%</span>
            <span>+100%</span>
          </div>
        </div>

        {/* CAC Inflation */}
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-semibold text-slate-300">CAC Inflation</label>
            <span className="text-xs font-bold font-mono text-rose-400">
              +{cacInflationPct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            step={10}
            value={cacInflationPct}
            onChange={(e) => setCacInflationPct(Number(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-rose-500"
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>0%</span>
            <span>+40%</span>
            <span>+80%</span>
          </div>
        </div>

      </div>

      {/* Stress Results Display */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-3 mb-4 border-b border-slate-800 gap-2">
          <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Simulated Venture Health Impact
          </span>
          <span className={`px-3 py-0.5 rounded-full text-xs font-extrabold border ${resilienceColor}`}>
            {resilienceStatus}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block mb-1">Adjusted Runway</span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-2xl font-black font-mono text-white">{newRunway} Mo</span>
              {runwayDelta !== 0 && (
                <span className={`text-xs font-mono font-bold ${runwayDelta < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  ({runwayDelta > 0 ? `+${runwayDelta}` : runwayDelta} Mo)
                </span>
              )}
            </div>
          </div>

          <div>
            <span className="text-slate-400 block mb-1">Monthly OpEx</span>
            <span className="text-2xl font-black font-mono text-rose-400">
              {currencySymbol}{(newBurnRate / 1000).toFixed(0)}k/mo
            </span>
          </div>

          <div>
            <span className="text-slate-400 block mb-1">Adjusted Breakeven</span>
            <span className="text-2xl font-black font-mono text-emerald-400">
              {adjustedBreakeven ? `Month ${adjustedBreakeven}` : 'Exceeds Runway'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block mb-1">Stress LTV:CAC</span>
            <span className="text-2xl font-black font-mono text-indigo-400">
              {adjustedLtvCac}x
            </span>
          </div>
        </div>
      </div>

    </div>
  );
};
