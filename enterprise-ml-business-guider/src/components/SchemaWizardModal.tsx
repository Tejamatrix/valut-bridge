import React, { useState } from 'react';
import { 
  Sparkles, 
  ChevronRight, 
  ChevronLeft, 
  Layers, 
  Target, 
  DollarSign, 
  Clock, 
  Cpu, 
  Send, 
  CheckCircle2, 
  Code, 
  X,
  HelpCircle,
  Lightbulb
} from 'lucide-react';
import { BusinessInputSchema, PipelineExecutionTrace, executeMLToLLMPipeline } from '../engine/pipelineEngine';
import { BUSINESS_IDEAS_DATASET, BusinessIdea } from '../data/businessIdeasDataset';

interface SchemaWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompletePipeline: (trace: PipelineExecutionTrace) => void;
  currentSchema: BusinessInputSchema;
}

export const SchemaWizardModal: React.FC<SchemaWizardModalProps> = ({
  isOpen,
  onClose,
  onCompletePipeline,
  currentSchema
}) => {
  const [step, setStep] = useState<number>(1);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('idea-1');
  const [isCustomIdea, setIsCustomIdea] = useState<boolean>(false);
  const [budgetTierFilter, setBudgetTierFilter] = useState<string>('all');
  
  const [schemaData, setSchemaData] = useState<BusinessInputSchema>({
    ...currentSchema
  });

  const [pipelineTrace, setPipelineTrace] = useState<PipelineExecutionTrace | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [activePipelineStep, setActivePipelineStep] = useState<number>(0);

  if (!isOpen) return null;

  const currencySymbol = schemaData.currency === 'USD' ? '$' : schemaData.currency === 'EUR' ? '€' : '£';

  const filteredIdeas = BUSINESS_IDEAS_DATASET.filter(idea => {
    if (budgetTierFilter === 'all') return true;
    return idea.budgetTier === budgetTierFilter;
  });

  const handleSelectPreset = (idea: BusinessIdea) => {
    setSelectedPresetId(idea.id);
    setIsCustomIdea(false);
    setSchemaData({
      ideaTitle: idea.title,
      domainStream: idea.domain,
      mainAims: idea.mainAims,
      budget: idea.budgetCap,
      currency: 'USD',
      timelineMonths: idea.suggestedDeadlineMonths,
      targetAudience: idea.targetAudience,
      monetizationStream: idea.monetizationStream
    });
  };

  const handleRunPipeline = () => {
    setIsProcessing(true);
    setActivePipelineStep(1);

    setTimeout(() => {
      setActivePipelineStep(2); // ML Model Feature Extraction
    }, 400);

    setTimeout(() => {
      setActivePipelineStep(3); // LLM REST Request Dispatch
    }, 900);

    setTimeout(() => {
      setActivePipelineStep(4); // LLM Response Validation
      const result = executeMLToLLMPipeline(schemaData);
      setPipelineTrace(result);
      setIsProcessing(false);
    }, 1400);
  };

  const handleApplyToDashboard = () => {
    if (pipelineTrace) {
      onCompletePipeline(pipelineTrace);
      onClose();
    } else {
      const result = executeMLToLLMPipeline(schemaData);
      onCompletePipeline(result);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#FFFFFF] text-slate-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Wizard Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-600 flex items-center justify-center font-bold">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Business Schema & ML ➔ LLM Pipeline Initiator
              </h2>
              <p className="text-xs text-slate-500">
                Configure your business parameters step-by-step and dispatch to the structured LLM pipeline
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Indicators */}
        <div className="px-6 py-2.5 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-500">
          <div className={`flex items-center gap-1.5 ${step === 1 ? 'text-blue-600' : step > 1 ? 'text-emerald-600' : ''}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === 1 ? 'bg-blue-600 text-white' : step > 1 ? 'bg-emerald-600 text-white' : 'bg-slate-200'}`}>1</span>
            <span>Idea & Domain</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <div className={`flex items-center gap-1.5 ${step === 2 ? 'text-blue-600' : step > 2 ? 'text-emerald-600' : ''}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === 2 ? 'bg-blue-600 text-white' : step > 2 ? 'bg-emerald-600 text-white' : 'bg-slate-200'}`}>2</span>
            <span>Main Aims</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <div className={`flex items-center gap-1.5 ${step === 3 ? 'text-blue-600' : step > 3 ? 'text-emerald-600' : ''}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === 3 ? 'bg-blue-600 text-white' : step > 3 ? 'bg-emerald-600 text-white' : 'bg-slate-200'}`}>3</span>
            <span>Budget & Cap</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <div className={`flex items-center gap-1.5 ${step === 4 ? 'text-blue-600' : step > 4 ? 'text-emerald-600' : ''}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === 4 ? 'bg-blue-600 text-white' : step > 4 ? 'bg-emerald-600 text-white' : 'bg-slate-200'}`}>4</span>
            <span>Timeline</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <div className={`flex items-center gap-1.5 ${step === 5 ? 'text-blue-600' : ''}`}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${step === 5 ? 'bg-blue-600 text-white' : 'bg-slate-200'}`}>5</span>
            <span>ML ➔ LLM Pipeline</span>
          </div>
        </div>

        {/* Wizard Step Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          
          {/* STEP 1: Idea & Domain */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Select or Enter Business Idea</h3>
                  <p className="text-xs text-slate-500">Pick from our curated dataset under specific budgets or define your custom idea.</p>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                  <button
                    onClick={() => setIsCustomIdea(false)}
                    className={`px-3 py-1 rounded-lg font-semibold transition ${!isCustomIdea ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
                  >
                    Curated Dataset ({BUSINESS_IDEAS_DATASET.length})
                  </button>
                  <button
                    onClick={() => setIsCustomIdea(true)}
                    className={`px-3 py-1 rounded-lg font-semibold transition ${isCustomIdea ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
                  >
                    Custom Idea
                  </button>
                </div>
              </div>

              {!isCustomIdea ? (
                <>
                  {/* Budget Tier Filters */}
                  <div className="flex gap-1.5 flex-wrap text-xs">
                    {[
                      { id: 'all', label: 'All Budgets' },
                      { id: 'under_15k', label: 'Micro (<$15k)' },
                      { id: 'under_50k', label: 'Seed (<$50k)' },
                      { id: 'under_200k', label: 'Growth (<$200k)' },
                      { id: 'under_1m', label: 'Enterprise (<$1M)' }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => setBudgetTierFilter(tab.id)}
                        className={`px-3 py-1 rounded-lg font-medium border transition ${
                          budgetTierFilter === tab.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Dataset Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
                    {filteredIdeas.map((idea) => {
                      const isSelected = selectedPresetId === idea.id;
                      return (
                        <div
                          key={idea.id}
                          onClick={() => handleSelectPreset(idea)}
                          className={`p-4 rounded-2xl border cursor-pointer transition text-left flex flex-col justify-between ${
                            isSelected
                              ? 'border-blue-500 bg-blue-50/50 shadow-sm'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <div>
                            <div className="flex justify-between items-start gap-2 mb-1.5">
                              <span className="text-[11px] font-semibold text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-full">
                                {idea.domain}
                              </span>
                              <span className="text-xs font-bold font-mono text-emerald-600">
                                ${idea.budgetCap.toLocaleString()} Cap
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">
                              {idea.title}
                            </h4>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                              {idea.summary}
                            </p>
                          </div>
                          <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between items-center text-[11px] text-slate-400">
                            <span>Deadline: ~{idea.suggestedDeadlineMonths} Months</span>
                            {isSelected && (
                              <span className="text-blue-600 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Selected
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* Custom Idea Inputs */
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Business Venture Title</label>
                    <input
                      type="text"
                      value={schemaData.ideaTitle}
                      onChange={(e) => setSchemaData(prev => ({ ...prev, ideaTitle: e.target.value }))}
                      placeholder="e.g. Autonomous Customer Voice Support Agent"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Domain & Technical Stream</label>
                    <select
                      value={schemaData.domainStream}
                      onChange={(e) => setSchemaData(prev => ({ ...prev, domainStream: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    >
                      <option value="FinTech & Payments">FinTech & Payments</option>
                      <option value="Healthcare AI & BioTech">Healthcare AI & BioTech</option>
                      <option value="Enterprise SaaS & MLOps">Enterprise SaaS & MLOps</option>
                      <option value="E-Commerce & Retail AI">E-Commerce & Retail AI</option>
                      <option value="Industrial Vision & Robotics">Industrial Vision & Robotics</option>
                      <option value="Cybersecurity & SOC AI">Cybersecurity & SOC AI</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Main Aims & Objectives */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Define Main Aims & Objectives</h3>
                <p className="text-xs text-slate-500">The LLM uses these aims to structure phase schedules and conversion metrics.</p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Main Strategic Aims (1 per line)</label>
                <textarea
                  rows={4}
                  value={schemaData.mainAims.join('\n')}
                  onChange={(e) => setSchemaData(prev => ({ ...prev, mainAims: e.target.value.split('\n').filter(Boolean) }))}
                  placeholder="Automate payment reconciliation&#10;Reduce chargebacks by 85%&#10;Deliver webhook API under 50ms"
                  className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Target Customer Audience</label>
                  <input
                    type="text"
                    value={schemaData.targetAudience}
                    onChange={(e) => setSchemaData(prev => ({ ...prev, targetAudience: e.target.value }))}
                    placeholder="e.g. Mid-market SaaS and e-commerce merchants"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Monetization Stream</label>
                  <input
                    type="text"
                    value={schemaData.monetizationStream}
                    onChange={(e) => setSchemaData(prev => ({ ...prev, monetizationStream: e.target.value }))}
                    placeholder="e.g. 0.15% volume fee + $299/mo subscription"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Budget & Financial Cap */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Capital Budget & Currency Cap</h3>
                <p className="text-xs text-slate-500">Sets total capital constraints for infrastructure, engineering, and GTM spend.</p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-semibold text-slate-600">Total Budget Allocation:</span>
                  <span className="text-2xl font-black font-mono text-emerald-600">
                    {currencySymbol}{schemaData.budget.toLocaleString()}
                  </span>
                </div>

                <input
                  type="range"
                  min={10000}
                  max={500000}
                  step={5000}
                  value={schemaData.budget}
                  onChange={(e) => setSchemaData(prev => ({ ...prev, budget: Number(e.target.value) }))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                />

                <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>$10,000 (Micro)</span>
                  <span>$50,000 (Seed)</span>
                  <span>$200,000 (Growth)</span>
                  <span>$500,000+ (Scale)</span>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-200">
                  {[15000, 45000, 100000, 250000].map(val => (
                    <button
                      key={val}
                      onClick={() => setSchemaData(prev => ({ ...prev, budget: val }))}
                      className={`text-xs px-3 py-1 rounded-lg border font-mono font-medium ${
                        schemaData.budget === val 
                          ? 'bg-emerald-600 text-white border-emerald-600' 
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      ${val.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Target Deadline & Timeline */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Launch Timeline & Milestone Deadline</h3>
                <p className="text-xs text-slate-500">Specifies the total delivery horizon for MVP, Pilot, and Commercial Scale.</p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-semibold text-slate-600">Total Horizon:</span>
                  <span className="text-2xl font-black font-mono text-blue-600">
                    {schemaData.timelineMonths} <span className="text-sm font-medium text-slate-500">Months</span>
                  </span>
                </div>

                <input
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={schemaData.timelineMonths}
                  onChange={(e) => setSchemaData(prev => ({ ...prev, timelineMonths: Number(e.target.value) }))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />

                <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>2 Mo (Rapid MVP)</span>
                  <span>6 Mo (Seed Pilot)</span>
                  <span>12 Mo (Standard)</span>
                  <span>24 Mo (Multi-tenant)</span>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-200">
                  {[3, 6, 9, 12, 18].map(m => (
                    <button
                      key={m}
                      onClick={() => setSchemaData(prev => ({ ...prev, timelineMonths: m }))}
                      className={`text-xs px-3 py-1 rounded-lg border font-mono font-medium ${
                        schemaData.timelineMonths === m 
                          ? 'bg-blue-600 text-white border-blue-600' 
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {m} Months
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: ML + LLM Pipeline Dispatch */}
          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Execute ML Pre-Scorer ➔ LLM REST Pipeline</h3>
                <p className="text-xs text-slate-500">
                  The structured schema travels through our ML feature model and dispatches as a typed REST request to the LLM.
                </p>
              </div>

              {/* Execution Flow Graphic */}
              <div className="bg-slate-900 text-slate-200 rounded-2xl p-5 space-y-4 font-mono text-xs">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                    <Cpu className="w-4 h-4" />
                    PIPELINE TELEMETRY TRACE
                  </span>
                  <span className="text-slate-400 text-[11px]">Mode: Strict JSON Schema</span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center space-x-2 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>[Step 1] Formatted Input Schema validated: 8 parameters mapped</span>
                  </div>
                  <div className={`flex items-center space-x-2 ${activePipelineStep >= 2 ? 'text-emerald-400' : 'text-slate-500'}`}>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>[Step 2] ML Model Feature Extractor computed feasibility weights</span>
                  </div>
                  <div className={`flex items-center space-x-2 ${activePipelineStep >= 3 ? 'text-emerald-400' : 'text-slate-500'}`}>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>[Step 3] REST Request sent to LLM endpoint with response_format=json_object</span>
                  </div>
                  <div className={`flex items-center space-x-2 ${activePipelineStep >= 4 ? 'text-emerald-400' : 'text-slate-500'}`}>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>[Step 4] LLM structured JSON response received & verified against dashboard schema</span>
                  </div>
                </div>

                {!pipelineTrace && !isProcessing && (
                  <button
                    onClick={handleRunPipeline}
                    className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg transition"
                  >
                    <Send className="w-4 h-4" />
                    <span>Trigger ML ➔ LLM Pipeline</span>
                  </button>
                )}

                {isProcessing && (
                  <div className="py-2.5 bg-slate-800 text-cyan-300 rounded-xl font-bold flex items-center justify-center gap-2 animate-pulse">
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Streaming LLM JSON output & compiling schedules...</span>
                  </div>
                )}

                {pipelineTrace && (
                  <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Response Status:</span>
                      <strong className="text-emerald-400">200 OK (Validated)</strong>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Projected Gross Volume:</span>
                      <strong className="text-white">${pipelineTrace.rawLLMResponse.grossVolume.toLocaleString()}</strong>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Generated Schedules:</span>
                      <strong className="text-white">{pipelineTrace.rawLLMResponse.schedules.length} Milestone Phases</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Wizard Footer Navigation */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          {step > 1 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100 transition flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : <div />}

          {step < 5 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition flex items-center gap-1.5 shadow-sm"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleApplyToDashboard}
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition flex items-center gap-2 shadow-md shadow-blue-500/25"
            >
              <span>Apply to Enterprise Dashboard</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
