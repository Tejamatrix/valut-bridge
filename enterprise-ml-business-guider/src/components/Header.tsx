import React from 'react';
import { 
  Building2, 
  Sparkles, 
  Download, 
  Printer, 
  Share2, 
  ShieldCheck, 
  Sliders, 
  Cpu, 
  Coins 
} from 'lucide-react';
import { BusinessInputs } from '../types';

interface HeaderProps {
  inputs: BusinessInputs;
  onPresetSelect: (preset: Partial<BusinessInputs>) => void;
  onOpenReport: () => void;
  onCurrencyChange: (c: 'USD' | 'EUR' | 'GBP') => void;
}

export const Header: React.FC<HeaderProps> = ({
  inputs,
  onPresetSelect,
  onOpenReport,
  onCurrencyChange
}) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const presets = [
    {
      label: 'LLM Agent SaaS ($1.5M / 18 Mo)',
      preset: {
        companyName: 'NexusAgentic AI',
        industry: 'enterprise_rag' as const,
        budget: 1500000,
        timelineMonths: 18,
        deploymentModel: 'saas_cloud' as const,
        riskProfile: 'balanced' as const,
        targetMarket: 'mid_market_b2b' as const,
        expectedUserBase: 12000,
        useProprietaryModel: false
      }
    },
    {
      label: 'Healthcare Vision AI ($5M / 24 Mo)',
      preset: {
        companyName: 'OmniPathology BioAI',
        industry: 'healthcare_ai' as const,
        budget: 5000000,
        timelineMonths: 24,
        deploymentModel: 'private_vpc' as const,
        riskProfile: 'conservative' as const,
        targetMarket: 'regulated_gov_defense' as const,
        expectedUserBase: 2500,
        useProprietaryModel: true
      }
    },
    {
      label: 'FinTech Risk Engine ($10M / 36 Mo)',
      preset: {
        companyName: 'QuantGuard Fraud AI',
        industry: 'fintech_risk' as const,
        budget: 10000000,
        timelineMonths: 36,
        deploymentModel: 'on_premise' as const,
        riskProfile: 'balanced' as const,
        targetMarket: 'enterprise_fortune500' as const,
        expectedUserBase: 45000,
        useProprietaryModel: true
      }
    },
    {
      label: 'Edge Vision QA ($600K / 12 Mo)',
      preset: {
        companyName: 'HyperOptic Robotics QA',
        industry: 'computer_vision' as const,
        budget: 600000,
        timelineMonths: 12,
        deploymentModel: 'edge_hybrid' as const,
        riskProfile: 'balanced' as const,
        targetMarket: 'mid_market_b2b' as const,
        expectedUserBase: 850,
        useProprietaryModel: false
      }
    }
  ];

  const handleCopyConfig = () => {
    navigator.clipboard.writeText(JSON.stringify(inputs, null, 2));
    alert('Enterprise Business Configuration copied to clipboard in JSON format.');
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0B0F19]/95 backdrop-blur-md border-b border-slate-800 text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
        
        {/* Brand & System Status */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-600 to-cyan-500 p-0.5 shadow-lg shadow-indigo-500/20">
            <div className="w-full h-full bg-[#0B0F19] rounded-[10px] flex items-center justify-center">
              <Cpu className="w-5 h-5 text-cyan-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-cyan-300 bg-clip-text text-transparent">
                AURA ML ENTERPRISE
              </span>
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 rounded-full flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                DETERMINISTIC V4.2
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Parametric Business Structure & Financial Roadmap Engine for Enterprise AI
            </p>
          </div>
        </div>

        {/* Preset Selector */}
        <div className="hidden lg:flex items-center space-x-2 bg-slate-900/90 border border-slate-800 rounded-lg p-1 text-xs">
          <span className="text-slate-400 px-2 font-medium flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Presets:
          </span>
          {presets.map((p, idx) => (
            <button
              key={idx}
              onClick={() => onPresetSelect(p.preset)}
              className="px-2.5 py-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Currency & Actions */}
        <div className="flex items-center space-x-2.5">
          {/* Currency selector */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs">
            {(['USD', 'EUR', 'GBP'] as const).map(c => (
              <button
                key={c}
                onClick={() => onCurrencyChange(c)}
                className={`px-2 py-1 rounded font-semibold transition ${
                  inputs.currency === c
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {c === 'USD' ? '$' : c === 'EUR' ? '€' : '£'}
              </button>
            ))}
          </div>

          <button
            onClick={handleCopyConfig}
            title="Export JSON Spec"
            className="p-2 text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => window.print()}
            title="Print Page / Save PDF"
            className="p-2 text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition no-print"
          >
            <Printer className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenReport}
            className="px-3.5 py-2 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white rounded-lg shadow-md shadow-indigo-600/25 flex items-center gap-1.5 transition no-print"
          >
            <Download className="w-4 h-4" />
            <span>Board Dossier</span>
          </button>
        </div>

      </div>
    </header>
  );
};
