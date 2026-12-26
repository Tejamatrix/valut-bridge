import React from 'react';
import { 
  Layers, 
  Target, 
  Zap, 
  DollarSign, 
  Truck, 
  ShieldCheck, 
  BarChart3, 
  Key, 
  HelpCircle 
} from 'lucide-react';
import { BusinessCanvasSection, BusinessInputs } from '../types';

interface BusinessModelCanvasProps {
  canvas: Record<string, BusinessCanvasSection>;
  inputs: BusinessInputs;
}

export const BusinessModelCanvas: React.FC<BusinessModelCanvasProps> = ({ canvas, inputs }) => {
  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            Enterprise AI Business Model Canvas (9-Box Matrix)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Strategic commercial posture synthesized for {inputs.companyName}
          </p>
        </div>
        <span className="text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full font-mono">
          Model: Enterprise AI B2B
        </span>
      </div>

      {/* 9-Box Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        
        {/* 1. Problem */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-rose-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-rose-400"></span>
              <span>Problem</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{canvas.problem?.description}</p>
            <ul className="space-y-2 text-xs text-slate-300">
              {canvas.problem?.items.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-rose-400 shrink-0 font-mono">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2. Solution */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-cyan-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
              <span>Solution</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{canvas.solution?.description}</p>
            <ul className="space-y-2 text-xs text-slate-300">
              {canvas.solution?.items.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-cyan-400 shrink-0 font-mono">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 3. Unique Value Proposition */}
        <div className="bg-slate-950/70 border border-indigo-900/40 rounded-xl p-4 flex flex-col justify-between lg:col-span-1 shadow-md shadow-indigo-950/20">
          <div>
            <div className="flex items-center space-x-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              <span>Value Proposition</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{canvas.valueProp?.description}</p>
            <ul className="space-y-2 text-xs text-slate-300">
              {canvas.valueProp?.items.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-indigo-400 shrink-0 font-mono">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 4. Unfair Advantage */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-amber-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              <span>Unfair Advantage</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{canvas.unfairAdvantage?.description}</p>
            <ul className="space-y-2 text-xs text-slate-300">
              {canvas.unfairAdvantage?.items.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-amber-400 shrink-0 font-mono">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 5. Customer Segments */}
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>Customer Segments</span>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{canvas.customerSegments?.description}</p>
            <ul className="space-y-2 text-xs text-slate-300">
              {canvas.customerSegments?.items.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-emerald-400 shrink-0 font-mono">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

      </div>

      {/* Bottom Channels & Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        
        {/* Channels */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-purple-400 text-xs font-bold uppercase tracking-wider mb-2">
            <Truck className="w-4 h-4" />
            <span>Distribution Channels</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {canvas.channels?.items.map((item, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="text-purple-400 shrink-0 font-mono">→</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Key Metrics */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-cyan-400 text-xs font-bold uppercase tracking-wider mb-2">
            <BarChart3 className="w-4 h-4" />
            <span>Key Metrics</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {canvas.keyMetrics?.items.map((item, i) => (
              <li key={i} className="flex items-start gap-1.5 font-mono">
                <span className="text-cyan-400 shrink-0">#</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Cost Structure */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-rose-400 text-xs font-bold uppercase tracking-wider mb-2">
            <DollarSign className="w-4 h-4" />
            <span>Cost Structure</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {canvas.costStructure?.items.map((item, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="text-rose-400 shrink-0 font-mono">-</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Revenue Streams */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-2">
            <DollarSign className="w-4 h-4" />
            <span>Revenue Streams</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {canvas.revenueStreams?.items.map((item, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="text-emerald-400 shrink-0 font-mono">+</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

      </div>

    </div>
  );
};
