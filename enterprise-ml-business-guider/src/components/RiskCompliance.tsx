import React from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  FileText, 
  Lock, 
  CheckCircle2, 
  Scale, 
  Clock, 
  AlertTriangle 
} from 'lucide-react';
import { ComplianceItem, BusinessInputs } from '../types';

interface RiskComplianceProps {
  compliance: ComplianceItem[];
  inputs: BusinessInputs;
}

export const RiskCompliance: React.FC<RiskComplianceProps> = ({ compliance, inputs }) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (n: number) => `${currencySymbol}${n.toLocaleString()}`;

  const getRiskClassificationBadge = (cls: ComplianceItem['euAiActClassification']) => {
    switch (cls) {
      case 'High Risk':
        return 'bg-rose-950/80 text-rose-300 border-rose-800';
      case 'General Purpose AI (Systemic)':
        return 'bg-purple-950/80 text-purple-300 border-purple-800';
      default:
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-800';
    }
  };

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Scale className="w-4 h-4 text-purple-400" />
            Regulatory Governance, EU AI Act & Enterprise Compliance Matrix
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit readiness schedule, certification timelines, and liability mitigation
          </p>
        </div>
        <span className="text-xs text-purple-300 bg-purple-950/60 border border-purple-800/60 px-3 py-1 rounded-full font-mono">
          GRC Framework: ISO 42001 + NIST AI RMF
        </span>
      </div>

      {/* Compliance Items Table */}
      <div className="space-y-3.5">
        {compliance.map((item) => (
          <div 
            key={item.id}
            className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:border-slate-700 transition"
          >
            <div className="space-y-1">
              <div className="flex items-center space-x-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <h4 className="text-sm font-bold text-white">{item.standard}</h4>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase font-mono ${getRiskClassificationBadge(item.euAiActClassification)}`}>
                  {item.euAiActClassification}
                </span>
              </div>
              <p className="text-xs text-slate-400 pl-6">
                {item.requirement}
              </p>
            </div>

            <div className="flex items-center space-x-3 text-xs font-mono shrink-0 pl-6 md:pl-0">
              <span className="text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                {item.timelineWeeks} Weeks Audit
              </span>

              <span className="text-emerald-400 font-bold bg-emerald-950/50 border border-emerald-800/50 px-2 py-0.5 rounded">
                {formatCurr(item.estimatedCost)}
              </span>

              <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-slate-300 font-semibold">
                {item.status}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Enterprise Security & IP Defensibility Checklist */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 text-xs">
        <h4 className="font-bold text-slate-200 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Lock className="w-4 h-4 text-cyan-400" />
          Enterprise AI Trust & IP Defensibility Safeguards
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-300">
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Zero Customer Data Training Policy:</strong> Contractual indemnity guaranteeing client telemetry and inputs are never back-propagated into model weights.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Adversarial Jailbreak Filter:</strong> Real-time heuristic + small-model guardrail intercepting prompt injections and indirect extraction attacks.
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Cryptographic Data Lineage:</strong> Immutable hashing (SHA-256) of every training corpus partition for verifiable copyright audit defense.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Automated Bias & Toxicity Regression Suite:</strong> Continuous CI/CD testing ensuring model output stays within 99.8% ethical variance bounds.
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
