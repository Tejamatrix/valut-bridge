import React from 'react';
import { 
  Calendar, 
  Flag, 
  CheckCircle2, 
  Target, 
  AlertCircle, 
  DollarSign, 
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { Milestone, BusinessInputs } from '../types';

interface MilestoneRoadmapProps {
  milestones: Milestone[];
  inputs: BusinessInputs;
}

export const MilestoneRoadmap: React.FC<MilestoneRoadmapProps> = ({ milestones, inputs }) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (n: number) => {
    if (n >= 1000000) return `${currencySymbol}${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${currencySymbol}${(n / 1000).toFixed(0)}k`;
    return `${currencySymbol}${n}`;
  };

  const getStatusBadge = (status: Milestone['status']) => {
    switch (status) {
      case 'Critical Path':
        return 'bg-rose-950/80 text-rose-300 border-rose-800';
      case 'Gate Check':
        return 'bg-amber-950/80 text-amber-300 border-amber-800';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-400" />
            Parametric Milestone Execution Roadmap & Gate Checks
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Auto-synchronized with {inputs.timelineMonths}-month timeline and ${ (inputs.budget / 1000000).toFixed(1) }M venture capital allocation
          </p>
        </div>
        <span className="text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
          Total Phases: {milestones.length}
        </span>
      </div>

      {/* Visual Timeline Bar */}
      <div className="relative w-full bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex justify-between text-xs text-slate-400 font-mono mb-2">
          <span>Month 1 (Kickoff)</span>
          <span>Month {Math.round(inputs.timelineMonths / 2)} (Midpoint Review)</span>
          <span>Month {inputs.timelineMonths} (Commercial Scale)</span>
        </div>
        
        <div className="grid grid-cols-5 gap-1.5 h-3 w-full rounded-full overflow-hidden bg-slate-800/80 p-0.5">
          {milestones.map((ms, idx) => (
            <div 
              key={ms.id} 
              className={`h-full rounded-full transition-all ${
                idx === 0 ? 'bg-cyan-500' :
                idx === 1 ? 'bg-indigo-500' :
                idx === 2 ? 'bg-amber-500' :
                idx === 3 ? 'bg-emerald-500' : 'bg-purple-500'
              }`}
              title={`${ms.name} (M${ms.startMonth} - M${ms.endMonth})`}
            />
          ))}
        </div>
      </div>

      {/* Phase Cards */}
      <div className="space-y-4">
        {milestones.map((ms, idx) => (
          <div 
            key={ms.id}
            className="bg-slate-950/60 border border-slate-800 hover:border-slate-700/80 rounded-xl p-5 transition relative overflow-hidden"
          >
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-800/80 pb-3 mb-4">
              
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-xs text-slate-300">
                  0{idx + 1}
                </div>
                <div>
                  <div className="text-[11px] font-mono text-cyan-400 font-semibold uppercase">
                    {ms.phase}
                  </div>
                  <h4 className="text-sm font-bold text-white mt-0.5">
                    {ms.name}
                  </h4>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-xs font-mono">
                <span className="bg-slate-900 border border-slate-800 px-2.5 py-1 rounded text-slate-300 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                  Months {ms.startMonth} – {ms.endMonth}
                </span>

                <span className="bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 px-2.5 py-1 rounded font-bold">
                  {formatCurr(ms.budgetAllocated)}
                </span>

                <span className={`px-2 py-0.5 rounded border uppercase text-[10px] font-bold ${getStatusBadge(ms.status)}`}>
                  {ms.status}
                </span>
              </div>

            </div>

            {/* Deliverables and KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              
              {/* Deliverables */}
              <div>
                <span className="text-slate-400 font-semibold mb-2 block uppercase text-[11px] tracking-wider">
                  Mandatory Phase Deliverables:
                </span>
                <ul className="space-y-1.5">
                  {ms.deliverables.map((deliv, dIdx) => (
                    <li key={dIdx} className="text-slate-300 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{deliv}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* KPIs & Acceptance Criteria */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3">
                <span className="text-indigo-300 font-semibold mb-2 block uppercase text-[11px] tracking-wider flex items-center gap-1">
                  <Target className="w-3.5 h-3.5 text-indigo-400" />
                  Phase Exit Criteria & Target KPIs:
                </span>
                <ul className="space-y-1.5 font-mono text-slate-300">
                  {ms.kpis.map((kpi, kIdx) => (
                    <li key={kIdx} className="flex items-center gap-2 text-slate-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                      <span>{kpi}</span>
                    </li>
                  ))}
                </ul>
              </div>

            </div>

          </div>
        ))}
      </div>

    </div>
  );
};
