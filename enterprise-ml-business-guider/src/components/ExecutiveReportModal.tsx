import React from 'react';
import { 
  X, 
  Printer, 
  Download, 
  Copy, 
  CheckCircle, 
  ShieldCheck, 
  Building, 
  Cpu, 
  TrendingUp, 
  Layers,
  Scale
} from 'lucide-react';
import { BusinessPlanEvaluation, BusinessInputs } from '../types';

interface ExecutiveReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: BusinessPlanEvaluation;
  inputs: BusinessInputs;
}

export const ExecutiveReportModal: React.FC<ExecutiveReportModalProps> = ({
  isOpen,
  onClose,
  plan,
  inputs
}) => {
  if (!isOpen) return null;

  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (n: number) => {
    if (n >= 1000000) return `${currencySymbol}${(n / 1000000).toFixed(2)}M`;
    if (n >= 1000) return `${currencySymbol}${(n / 1000).toFixed(0)}k`;
    return `${currencySymbol}${n.toLocaleString()}`;
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadMarkdown = () => {
    const md = `# ENTERPRISE STRATEGIC BUSINESS DOSSIER
## ${inputs.companyName.toUpperCase()} — MACHINE LEARNING VENTURE ARCHITECTURE

**Generated On:** ${new Date().toLocaleDateString()}
**Status:** Live Strategic Plan (Deterministic Engine v4.2)

---

### 1. EXECUTIVE SCORECARD
- **Total Capital Budget:** ${formatCurr(inputs.budget)}
- **Timeline / Runway:** ${inputs.timelineMonths} Months (${plan.runwayMonths} months computed runway)
- **Feasibility Score:** ${plan.feasibilityScore} / 100
- **AI Readiness Index:** ${plan.aiReadinessScore} / 100
- **Target Exit ARR:** ${formatCurr(plan.projectedArrEnd)}
- **Gross Margin Projected:** ${plan.grossMarginProjected}%
- **Monthly OpEx Burn Rate:** ${formatCurr(plan.burnRateMonthly)} / month
- **Breakeven Month:** ${plan.breakevenMonth ? `Month ${plan.breakevenMonth}` : 'Post-Timeline (>60m)'}
- **LTV:CAC Ratio:** ${plan.ltvCacRatio}x (LTV: ${formatCurr(plan.ltvProjected)} vs CAC: ${formatCurr(plan.cacProjected)})

---

### 2. BUSINESS STRUCTURE & TALENT ALLOCATION
Total Headcount: ${plan.departments.reduce((s, d) => s + d.headcount, 0)} Members
Annual Payroll: ${formatCurr(plan.departments.reduce((s, d) => s + d.annualCost, 0))}

${plan.departments.map(d => `#### ${d.name} (${d.headcount} Team Members)
- Annual Budget: ${formatCurr(d.annualCost)} (${d.percentageOfBudget}% of venture capital)
- Roles:
${d.roles.map(r => `  * ${r.title} (x${r.count}) - ${r.seniority} - Base: ${formatCurr(r.baseSalary)}/yr (Hire: Month ${r.hiringMonth})`).join('\n')}`).join('\n\n')}

---

### 3. ML COMPUTE & TOKENOMICS INFRASTRUCTURE
- **GPU Hardware Tier:** ${plan.infra.gpuCount}x ${plan.infra.gpuType}
- **Monthly GPU Burn:** ${formatCurr(plan.infra.monthlyGpuCost)} / month
- **Inference Volume:** ${plan.infra.tokenomicsEstimates.monthlyInputTokensM}M input / ${plan.infra.tokenomicsEstimates.monthlyOutputTokensM}M output tokens per month
- **Unit Tokenomics Cost:** ${currencySymbol}${plan.infra.tokenomicsEstimates.costPerMillionTokens.toFixed(2)} / 1M tokens
- **Total Infrastructure Capital:** ${formatCurr(plan.infra.totalInfraCostTimeline)}
- **Cloud Architecture:** ${plan.infra.recommendedCloudProvider}

---

### 4. STRATEGIC EXECUTION MILESTONES
${plan.milestones.map((ms, idx) => `#### Phase 0${idx + 1}: ${ms.name} (Months ${ms.startMonth} - ${ms.endMonth})
- Status: ${ms.status}
- Budget Allocated: ${formatCurr(ms.budgetAllocated)}
- Mandatory Deliverables:
${ms.deliverables.map(del => `  * ${del}`).join('\n')}
- Exit KPIs:
${ms.kpis.map(k => `  * ${k}`).join('\n')}`).join('\n\n')}

---

### 5. REGULATORY COMPLIANCE & GOVERNANCE MATRIX
- EU AI Act Classification: ${plan.compliance[0]?.euAiActClassification || 'High Risk'}
${plan.compliance.map(c => `- **${c.standard}:** ${c.requirement} (Audit: ${c.timelineWeeks} wks, Cost: ${formatCurr(c.estimatedCost)})`).join('\n')}

---
*Confidential — For Board of Directors and Qualified Investment Committee Review Only.*
`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${inputs.companyName.toLowerCase().replace(/\s+/g, '-')}-business-dossier.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#0B0F19] border border-slate-800 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl text-slate-200">
        
        {/* Modal Sticky Header */}
        <div className="sticky top-0 bg-[#0B0F19]/95 backdrop-blur border-b border-slate-800 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center space-x-2.5">
            <Building className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Executive Board Dossier & Strategic Business Plan
              </h2>
              <p className="text-xs text-slate-400">
                {inputs.companyName} • Confidential Enterprise Memo
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleDownloadMarkdown}
              className="px-3 py-1.5 text-xs bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 hover:text-white flex items-center gap-1.5 transition"
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span>Export .MD</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold flex items-center gap-1.5 transition shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-8 space-y-8">
          
          {/* Executive Overview */}
          <div className="border-b border-slate-800 pb-6">
            <div className="flex justify-between items-start">
              <div>
                <span className="text-xs uppercase tracking-widest text-indigo-400 font-mono font-bold">
                  Enterprise ML Strategic Dossier
                </span>
                <h1 className="text-2xl font-black text-white mt-1">
                  {inputs.companyName}
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Target Domain: <strong className="text-slate-200">{inputs.industry.replace(/_/g, ' ').toUpperCase()}</strong> • Deployment: <strong className="text-slate-200">{inputs.deploymentModel.replace(/_/g, ' ').toUpperCase()}</strong>
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs font-mono text-slate-400">Capital Sizing</span>
                <div className="text-2xl font-black text-emerald-400 font-mono">
                  {formatCurr(inputs.budget)}
                </div>
                <span className="text-xs text-slate-500 font-mono">{inputs.timelineMonths} Months Horizon</span>
              </div>
            </div>
          </div>

          {/* Key Performance Indicators Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Feasibility Rating</span>
              <span className="text-xl font-bold text-white mt-0.5 block">{plan.feasibilityScore} / 100</span>
            </div>
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Monthly Burn</span>
              <span className="text-xl font-bold text-rose-400 mt-0.5 block">{formatCurr(plan.burnRateMonthly)}</span>
            </div>
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[11px]">Target Exit ARR</span>
              <span className="text-xl font-bold text-emerald-400 mt-0.5 block">{formatCurr(plan.projectedArrEnd)}</span>
            </div>
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[11px]">LTV:CAC Ratio</span>
              <span className="text-xl font-bold text-indigo-400 mt-0.5 block">{plan.ltvCacRatio}x</span>
            </div>
          </div>

          {/* Department Headcount Breakdown */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Building className="w-4 h-4 text-indigo-400" />
              Headcount & Organizational Structure ({plan.departments.reduce((s, d) => s + d.headcount, 0)} Total Team)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {plan.departments.map(d => (
                <div key={d.name} className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 text-xs">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-bold text-white">{d.name}</span>
                    <span className="text-indigo-400 font-mono font-semibold">{d.headcount} Personnel</span>
                  </div>
                  <div className="text-slate-400 text-[11px] font-mono mb-2">
                    Annual Payroll: <strong className="text-emerald-400">{formatCurr(d.annualCost)}</strong>
                  </div>
                  <ul className="space-y-1 text-slate-300 text-[11px]">
                    {d.roles.map(r => (
                      <li key={r.id} className="flex justify-between">
                        <span>• {r.title}</span>
                        <span className="text-slate-400 font-mono">Month {r.hiringMonth}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Compute & Infrastructure */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Machine Learning Compute & Tokenomics Architecture
            </h3>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 text-xs space-y-2">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">GPU Cluster Hardware:</span>
                <span className="font-mono text-white font-bold">{plan.infra.gpuCount}x {plan.infra.gpuType}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Monthly GPU Burn:</span>
                <span className="font-mono text-amber-400 font-bold">{formatCurr(plan.infra.monthlyGpuCost)} / month</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Total Infra Timeline Allocation:</span>
                <span className="font-mono text-emerald-400 font-bold">{formatCurr(plan.infra.totalInfraCostTimeline)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Orchestration & Cloud Platform:</span>
                <span className="font-mono text-cyan-400 font-semibold">{plan.infra.recommendedCloudProvider}</span>
              </div>
            </div>
          </div>

          {/* Milestones */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Execution Milestones & Exit Gates
            </h3>
            <div className="space-y-2 text-xs">
              {plan.milestones.map((ms, idx) => (
                <div key={ms.id} className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                  <div>
                    <span className="font-bold text-white block">0{idx + 1}. {ms.name}</span>
                    <span className="text-slate-400 text-[11px] font-mono">Months {ms.startMonth} - {ms.endMonth} • {ms.status}</span>
                  </div>
                  <span className="font-mono font-bold text-emerald-400">
                    {formatCurr(ms.budgetAllocated)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Governance & Compliance */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Scale className="w-4 h-4 text-purple-400" />
              Regulatory Governance & EU AI Act Conformance
            </h3>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 text-xs space-y-2">
              {plan.compliance.map(c => (
                <div key={c.id} className="flex justify-between items-center border-b border-slate-800/80 last:border-0 pb-2 last:pb-0">
                  <div>
                    <span className="font-bold text-white block">{c.standard}</span>
                    <span className="text-slate-400 text-[11px]">{c.requirement}</span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="text-purple-300 block font-semibold">{c.euAiActClassification}</span>
                    <span className="text-slate-400 text-[11px]">{c.timelineWeeks} Wks • {formatCurr(c.estimatedCost)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="border-t border-slate-800 px-6 py-4 flex justify-between items-center bg-slate-950/80 text-xs text-slate-500 font-mono">
          <span>Engine: AURA ML v4.2 • Deterministic Synthesis</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition"
          >
            Close Dossier
          </button>
        </div>

      </div>
    </div>
  );
};
