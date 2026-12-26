import React, { useState } from 'react';
import { 
  Bot, 
  Send, 
  Sparkles, 
  MessageSquare, 
  Lightbulb, 
  CheckCircle2, 
  HelpCircle,
  Cpu
} from 'lucide-react';
import { BusinessPlanEvaluation, BusinessInputs } from '../types';

interface StrategicAICoPilotProps {
  plan: BusinessPlanEvaluation;
  inputs: BusinessInputs;
}

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: string;
}

export const StrategicAICoPilot: React.FC<StrategicAICoPilotProps> = ({ plan, inputs }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'ai',
      text: `Hello! I am your Enterprise Strategic AI Advisor. I've analyzed your parameters for ${inputs.companyName}: a $${(inputs.budget/1000000).toFixed(1)}M capital plan across ${inputs.timelineMonths} months in ${inputs.industry.replace('_', ' ')}. Your calculated Feasibility Score is ${plan.feasibilityScore}/100 with a ${plan.runwayMonths}-month runway. How can I assist your business structuring or board defense today?`,
      timestamp: 'Just now'
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const quickPrompts = [
    'How do we reduce GPU inference cost by 40%?',
    'What are our exact EU AI Act compliance risks?',
    'How should we structure our enterprise SLA & pricing?',
    'What are the key hiring sequence bottlenecks?'
  ];

  const generateAIResponse = (userQuery: string): string => {
    const q = userQuery.toLowerCase();

    if (q.includes('gpu') || q.includes('inference') || q.includes('cost') || q.includes('compute')) {
      return `To reduce your ${plan.infra.gpuType} inference burn (${plan.infra.monthlyGpuCost.toLocaleString()}/mo):
1. **Dynamic Weight Quantization:** Transition from FP16 to FP8 or AWQ (4-bit/8-bit), cutting GPU VRAM consumption by 48% with <0.3% degradation in benchmark accuracy.
2. **Speculative Decoding:** Pair a 3B draft model with your primary model to decode 2.8x faster per token.
3. **Continuous Paged Batching:** Use vLLM or TensorRT-LLM to eliminate memory fragmentation, boosting concurrent requests per GPU instance from 12 to 50+.
4. **Spot / Reserved Hybrid:** Purchase 1-year reserved instances for base load (38% discount) and spill peak traffic to serverless containers.`;
    }

    if (q.includes('eu ai act') || q.includes('compliance') || q.includes('legal') || q.includes('regulation')) {
      return `Regarding regulatory governance for ${inputs.industry}:
1. **Classification:** Your solution falls under **${plan.compliance[0]?.euAiActClassification || 'High-Risk Annex III'}**.
2. **Obligations:** You must maintain a formal Technical Documentation File (Article 11), establish a continuous Post-Market Monitoring System (Article 72), and enable Human-in-the-Loop oversight (Article 14).
3. **Data Lineage:** Maintain verifiable SHA-256 logs of all pre-training/fine-tuning datasets to satisfy copyright transparency obligations.
4. **Third-Party Pen Test:** Ensure your ${plan.compliance.find(c => c.standard.includes('SOC2'))?.standard || 'SOC2'} audit covers prompt-injection vectors and model inversion defenses.`;
    }

    if (q.includes('sla') || q.includes('pricing') || q.includes('contract') || q.includes('revenue')) {
      return `Recommended Enterprise Pricing & SLA Structure:
1. **Three-Tier Packaging:**
   - **Pilot/POC:** $35,000 fixed for 90 days (10 seats, private tenant).
   - **Enterprise Production:** $${(inputs.budget > 1000000 ? 120000 : 65000).toLocaleString()}/year base platform fee + token overage billing.
   - **Dedicated Enclave/On-Prem:** +35% premium for air-gapped sovereign VPC.
2. **SLA Guarantees:** 99.95% uptime with financial penalties (5-10% service credit) for downtime exceeding 22 minutes/month.
3. **Latency SLA:** P95 response time guaranteed under 150ms for synchronous queries.`;
    }

    if (q.includes('hire') || q.includes('hiring') || q.includes('team') || q.includes('talent')) {
      return `Optimal Hiring Cadence for ${inputs.timelineMonths}-Month Lifecycle:
1. **Months 1-2:** Prioritize your Principal MLOps Engineer and Lead AI Scientist. Establishing the deterministic evaluation pipeline and vLLM cluster is the primary critical path.
2. **Months 3-4:** Bring in your Enterprise Solutions Architect once design partners begin VPC sandbox testing.
3. **Post-Audit (Month ${Math.round(inputs.timelineMonths * 0.4)}):** Scale Account Executives to ramp outbound sales pipelines once SOC2 compliance is certified.`;
    }

    return `Strategic Analysis for ${inputs.companyName}:
Based on your ${inputs.riskProfile} posture and ${inputs.targetMarket.replace(/_/g, ' ')} focus, your unit economics are strong (${plan.ltvCacRatio}x LTV/CAC, ${plan.grossMarginProjected}% gross margin). To accelerate your trajectory towards the ${plan.breakevenMonth ? `Month ${plan.breakevenMonth}` : 'planned'} breakeven milestone, focus on converting initial pilots into multi-year commitments with upfront annual invoicing to preserve working capital.`;
  };

  const handleSend = (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: 'Just now'
    };

    setMessages(prev => [...prev, userMsg]);
    if (!textToSend) setInputText('');
    setIsThinking(true);

    setTimeout(() => {
      const response = generateAIResponse(text);
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: response,
        timestamp: 'Just now'
      };
      setMessages(prev => [...prev, aiMsg]);
      setIsThinking(false);
    }, 600);
  };

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 flex flex-col h-[600px]">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <span>Strategic Enterprise AI Advisory Co-Pilot</span>
              <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.2 rounded font-mono">
                AURA-LLM
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Interactive strategic advisory on tokenomics, compliance, investor defense & GTM
            </p>
          </div>
        </div>
        <span className="text-xs text-emerald-400 font-mono flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          Context Synced
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-2 overflow-x-auto pb-1 text-xs">
        {quickPrompts.map((prompt, i) => (
          <button
            key={i}
            onClick={() => handleSend(prompt)}
            className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition flex items-center gap-1.5"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            <span>{prompt}</span>
          </button>
        ))}
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl p-4 leading-relaxed whitespace-pre-line ${
                msg.sender === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-none'
                  : 'bg-slate-950/80 border border-slate-800 text-slate-200 rounded-tl-none shadow-md'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}

        {isThinking && (
          <div className="flex justify-start">
            <div className="bg-slate-950/80 border border-slate-800 text-slate-400 rounded-2xl rounded-tl-none p-3 flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce"></span>
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:0.2s]"></span>
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:0.4s]"></span>
              <span className="text-[11px] ml-1">Analyzing venture telemetry...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input Field */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center space-x-2 pt-2 border-t border-slate-800"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={`Ask strategic question about ${inputs.companyName}'s business plan or compute...`}
          className="flex-1 bg-slate-900 border border-slate-700 text-slate-100 rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:border-indigo-500 placeholder-slate-500"
        />
        <button
          type="submit"
          className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition shadow-md shadow-indigo-600/30 flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

    </div>
  );
};
