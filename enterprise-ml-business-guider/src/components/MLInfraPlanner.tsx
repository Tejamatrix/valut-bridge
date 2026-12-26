import React from 'react';
import { 
  Cpu, 
  Server, 
  Database, 
  HardDrive, 
  Layers, 
  Zap, 
  Cloud, 
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { InfraSpecification, BusinessInputs } from '../types';

interface MLInfraPlannerProps {
  infra: InfraSpecification;
  inputs: BusinessInputs;
}

export const MLInfraPlanner: React.FC<MLInfraPlannerProps> = ({ infra, inputs }) => {
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (n: number) => `${currencySymbol}${n.toLocaleString()}`;

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4 gap-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            ML Infrastructure, GPU Cluster & Tokenomics Architecture
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Parametrically sized compute, distributed vector indexes, and cloud hosting economics
          </p>
        </div>
        <div className="text-xs text-slate-300 bg-cyan-950/60 border border-cyan-800/60 px-3 py-1 rounded-full font-mono">
          Recommended: {infra.recommendedCloudProvider}
        </div>
      </div>

      {/* GPU Sizing Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex items-center space-x-2 text-slate-400 text-xs font-medium mb-1">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>GPU Hardware Tier</span>
          </div>
          <div className="text-lg font-bold font-mono text-white">
            {infra.gpuType}
          </div>
          <div className="text-xs text-cyan-400 font-mono mt-1 font-semibold">
            {infra.gpuCount} Dedicated Units
          </div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex items-center space-x-2 text-slate-400 text-xs font-medium mb-1">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Monthly GPU Burn</span>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-400">
            {formatCurr(infra.monthlyGpuCost)}
            <span className="text-xs text-slate-500 font-normal"> / mo</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono">
            {infra.monthlyInferenceHours.toLocaleString()} active hrs / mo
          </div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex items-center space-x-2 text-slate-400 text-xs font-medium mb-1">
            <Database className="w-4 h-4 text-purple-400" />
            <span>Vector DB & Storage</span>
          </div>
          <div className="text-2xl font-bold font-mono text-purple-300">
            {formatCurr(infra.monthlyVectorDbCost + infra.monthlyStorageCost)}
            <span className="text-xs text-slate-500 font-normal"> / mo</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono">
            Vector + Warm object tiers
          </div>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
          <div className="flex items-center space-x-2 text-slate-400 text-xs font-medium mb-1">
            <Server className="w-4 h-4 text-emerald-400" />
            <span>Total Timeline Infra Cap</span>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {formatCurr(infra.totalInfraCostTimeline)}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono">
            Over {inputs.timelineMonths} months
          </div>
        </div>

      </div>

      {/* Tokenomics & Ingestion Throughput */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
        <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-400" />
          Enterprise Tokenomics & Inference Volume Sizing
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          
          <div className="bg-slate-950/80 p-4 rounded-lg border border-slate-800/80">
            <span className="text-slate-400 block mb-1">Monthly Input Token Throughput</span>
            <span className="text-xl font-bold font-mono text-slate-100">
              {infra.tokenomicsEstimates.monthlyInputTokensM.toLocaleString()} Million
            </span>
            <p className="text-[11px] text-slate-500 mt-1">Context ingestion, vector search payloads, system prompts</p>
          </div>

          <div className="bg-slate-950/80 p-4 rounded-lg border border-slate-800/80">
            <span className="text-slate-400 block mb-1">Monthly Output Generation</span>
            <span className="text-xl font-bold font-mono text-slate-100">
              {infra.tokenomicsEstimates.monthlyOutputTokensM.toLocaleString()} Million
            </span>
            <p className="text-[11px] text-slate-500 mt-1">Synthesized reports, structured JSON schemas, auto-redlines</p>
          </div>

          <div className="bg-slate-950/80 p-4 rounded-lg border border-slate-800/80">
            <span className="text-slate-400 block mb-1">Unit Inference Cost</span>
            <span className="text-xl font-bold font-mono text-emerald-400">
              {currencySymbol}{infra.tokenomicsEstimates.costPerMillionTokens.toFixed(2)} / 1M Tokens
            </span>
            <p className="text-[11px] text-slate-500 mt-1">Blended vLLM quantized inference cost benchmark</p>
          </div>

        </div>
      </div>

      {/* Cloud & Edge Hardware Specs Comparison */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 text-xs">
        <h4 className="font-bold text-slate-200 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Cloud className="w-4 h-4 text-cyan-400" />
          Hardware & Cloud Orchestration Guidelines
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-300">
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Inference Optimization Engine:</strong> Deploy vLLM with PagedAttention and TensorRT-LLM (FP8 / AWQ quantization) to double throughput per GPU node.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Cold-Start & Auto-Scaling:</strong> Leverage Ray or Kubernetes KEDA metrics to scale GPU worker replicas from 1 to {infra.gpuCount} in under 45 seconds during burst traffic.
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Zero-Egress Private VPC:</strong> Data enclaves configured with AWS PrivateLink / Azure Private Endpoints ensure enterprise confidential payloads never cross public internet.
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-100">Vector Index Architecture:</strong> Hybrid HNSW dense embeddings coupled with BM25 sparse lexical inverted indexes for sub-15ms reranking precision.
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
