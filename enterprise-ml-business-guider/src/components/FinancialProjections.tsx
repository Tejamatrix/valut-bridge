import React, { useState } from 'react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend,
  LineChart,
  Line
} from 'recharts';
import { 
  TrendingUp, 
  DollarSign, 
  ShieldCheck, 
  Activity, 
  CheckCircle,
  HelpCircle
} from 'lucide-react';
import { BusinessPlanEvaluation, BusinessInputs } from '../types';

interface FinancialProjectionsProps {
  plan: BusinessPlanEvaluation;
  inputs: BusinessInputs;
}

export const FinancialProjections: React.FC<FinancialProjectionsProps> = ({ plan, inputs }) => {
  const [activeTab, setActiveTab] = useState<'cashflow' | 'montecarlo' | 'uniteconomics'>('cashflow');
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const formatCurr = (num: number) => {
    if (Math.abs(num) >= 1000000) return `${currencySymbol}${(num / 1000000).toFixed(1)}M`;
    if (Math.abs(num) >= 1000) return `${currencySymbol}${(num / 1000).toFixed(0)}k`;
    return `${currencySymbol}${num}`;
  };

  // Prepare chart data for standard timeline
  const chartData = plan.financialTimeline.map((item) => ({
    month: `M${item.month}`,
    revenue: item.projectedRevenue,
    cumulativeSpend: item.cumulativeSpend,
    cashRemaining: item.cashRemaining,
    spendMonthly: item.totalSpend,
    clients: item.activeEnterpriseClients
  }));

  // Prepare Monte Carlo chart data
  const monteCarloData = plan.monteCarlo.percentile50.map((val, idx) => ({
    month: `M${idx + 1}`,
    p10: plan.monteCarlo.percentile10[idx],
    p50: val,
    p90: plan.monteCarlo.percentile90[idx]
  }));

  return (
    <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      
      {/* Tab Switcher & Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Financial Engine & 1,000-Run Monte Carlo Stochastic Model
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Dynamic P&L, burn dynamics, and probabilistic confidence bounds
          </p>
        </div>

        <div className="flex items-center space-x-1 bg-slate-900 border border-slate-800 p-1 rounded-xl text-xs">
          <button
            onClick={() => setActiveTab('cashflow')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition ${
              activeTab === 'cashflow'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Cashflow & Burn
          </button>
          <button
            onClick={() => setActiveTab('montecarlo')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'montecarlo'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-purple-300" />
            Monte Carlo (P10/P50/P90)
          </button>
          <button
            onClick={() => setActiveTab('uniteconomics')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition ${
              activeTab === 'uniteconomics'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Unit Economics
          </button>
        </div>
      </div>

      {/* Main Chart Section */}
      {activeTab === 'cashflow' && (
        <div className="space-y-4">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorSpend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} tickFormatter={formatCurr} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }}
                  formatter={(val: any) => [formatCurr(Number(val)), '']}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Area 
                  type="monotone" 
                  dataKey="cashRemaining" 
                  name="Cash Balance" 
                  stroke="#06b6d4" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorCash)" 
                />
                <Area 
                  type="monotone" 
                  dataKey="revenue" 
                  name="Monthly Revenue" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorRev)" 
                />
                <Area 
                  type="monotone" 
                  dataKey="cumulativeSpend" 
                  name="Cumulative Capital Deployed" 
                  stroke="#f43f5e" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorSpend)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
            <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block">Initial Budget</span>
              <span className="text-base font-bold font-mono text-white">{formatCurr(inputs.budget)}</span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block">Monthly OpEx Burn</span>
              <span className="text-base font-bold font-mono text-rose-400">{formatCurr(plan.burnRateMonthly)}/mo</span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block">Breakeven Month</span>
              <span className="text-base font-bold font-mono text-emerald-400">
                {plan.breakevenMonth ? `Month ${plan.breakevenMonth}` : 'N/A (>60m)'}
              </span>
            </div>
            <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 block">Enterprise Clients (End)</span>
              <span className="text-base font-bold font-mono text-cyan-400">
                {chartData[chartData.length - 1]?.clients || 0} Accounts
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Monte Carlo Section */}
      {activeTab === 'montecarlo' && (
        <div className="space-y-4">
          <div className="bg-purple-950/20 border border-purple-800/40 rounded-xl p-3 text-xs text-purple-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-purple-400" />
              <span>
                <strong>1,000-Iteration Stochastic Simulation:</strong> Normal random walk modeling revenue volatility, sales cycle jitter, and cloud compute cost variance.
              </span>
            </div>
            <span className="font-mono font-bold text-purple-300">
              Median ROI: +{plan.monteCarlo.medianRoi}%
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monteCarloData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} tickFormatter={formatCurr} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px' }}
                  formatter={(val: any) => [formatCurr(Number(val)), '']}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Line 
                  type="monotone" 
                  dataKey="p90" 
                  name="90th Percentile (Bull Case)" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line 
                  type="monotone" 
                  dataKey="p50" 
                  name="50th Percentile (Median Base)" 
                  stroke="#a855f7" 
                  strokeWidth={3}
                  dot={false}
                />
                <Line 
                  type="monotone" 
                  dataKey="p10" 
                  name="10th Percentile (Bear Case)" 
                  stroke="#f43f5e" 
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block mb-1">Probability of Sustained Profitability</span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                {plan.monteCarlo.probabilityOfProfitability}%
              </span>
              <p className="text-[11px] text-slate-500 mt-1">Runs maintaining positive net cashflow</p>
            </div>
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block mb-1">Risk of Capital Depletion</span>
              <span className="text-xl font-bold font-mono text-rose-400">
                {plan.monteCarlo.probabilityOfRunwayExhaustion}%
              </span>
              <p className="text-[11px] text-slate-500 mt-1">Runs requiring emergency bridge funding</p>
            </div>
            <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block mb-1">Stochastic Median Breakeven</span>
              <span className="text-xl font-bold font-mono text-purple-400">
                {plan.monteCarlo.medianBreakevenMonth ? `Month ${plan.monteCarlo.medianBreakevenMonth}` : 'Delayed (>60m)'}
              </span>
              <p className="text-[11px] text-slate-500 mt-1">Median month reaching cash breakeven</p>
            </div>
          </div>
        </div>
      )}

      {/* Unit Economics Section */}
      {activeTab === 'uniteconomics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
              <span className="text-xs text-slate-400 font-medium">Customer Acquisition Cost (CAC)</span>
              <div className="text-2xl font-bold font-mono text-white mt-1">
                {formatCurr(plan.cacProjected)}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Blended sales & marketing spend</span>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
              <span className="text-xs text-slate-400 font-medium">Customer Lifetime Value (LTV)</span>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                {formatCurr(plan.ltvProjected)}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Based on margin & annual retention</span>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
              <span className="text-xs text-slate-400 font-medium">Gross Margin Projection</span>
              <div className="text-2xl font-bold font-mono text-cyan-400 mt-1">
                {plan.grossMarginProjected}%
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Post-GPU compute & hosting costs</span>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl">
              <span className="text-xs text-slate-400 font-medium">CAC Payback Period</span>
              <div className="text-2xl font-bold font-mono text-indigo-400 mt-1">
                {Math.round((plan.cacProjected / (plan.ltvProjected / 36)))} Months
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">Target &lt; 12 months for enterprise</span>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 text-xs text-slate-300">
            <h4 className="font-bold text-white mb-2 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              Enterprise AI Venture Benchmarks
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <strong className="text-slate-200 block mb-0.5">LTV / CAC Multiple:</strong>
                <p className="text-slate-400">
                  {plan.ltvCacRatio}x. Benchmark is 3.0x - 5.0x. Higher ratios indicate pricing power and capital efficiency.
                </p>
              </div>
              <div>
                <strong className="text-slate-200 block mb-0.5">Inference Gross Margin:</strong>
                <p className="text-slate-400">
                  {plan.grossMarginProjected}%. Traditional SaaS averages 80%. AI SaaS averages 70-85% due to GPU token burn.
                </p>
              </div>
              <div>
                <strong className="text-slate-200 block mb-0.5">Capital Efficiency Score:</strong>
                <p className="text-slate-400">
                  {plan.capitalEfficiencyScore}/100. Measures revenue generated per dollar of venture capital consumed.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
