import React, { useState } from 'react';
import { 
  Search, 
  Bell, 
  Link as LinkIcon, 
  Calendar as CalendarIcon, 
  ChevronDown, 
  Plus, 
  MoreHorizontal, 
  Sparkles, 
  ArrowUpRight, 
  Layers, 
  Cpu, 
  Sliders, 
  CheckCircle2, 
  Clock, 
  FileText,
  TrendingUp,
  X,
  Code
} from 'lucide-react';
import { PipelineExecutionTrace } from '../engine/pipelineEngine';

interface ZentraDashboardProps {
  trace: PipelineExecutionTrace;
  onOpenSchemaWizard: () => void;
}

export const ZentraDashboard: React.FC<ZentraDashboardProps> = ({
  trace,
  onOpenSchemaWizard
}) => {
  const [activeNav, setActiveNav] = useState('Home');
  const [showPipelineTraceModal, setShowPipelineTraceModal] = useState(false);
  const [showSchedulesModal, setShowSchedulesModal] = useState(false);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(2); // default hovering "Successful" (index 2)
  const [interactiveQuery, setInteractiveQuery] = useState(
    'I want to know what caused the drop-off from authorized to /successful payments |'
  );
  const [queryResponse, setQueryResponse] = useState<string | null>(null);

  const { inputSchema, rawLLMResponse, mlFeatures, llmRestRequest } = trace;
  const currencySymbol = inputSchema.currency === 'USD' ? '$' : inputSchema.currency === 'EUR' ? '€' : '£';

  // Format currency helpers
  const formatCurr = (n: number) => `${currencySymbol}${n.toLocaleString()}`;

  const navItems = [
    'Home',
    'Payments',
    'Balances',
    'Customers',
    'Products',
    'Billing',
    'Reports',
    'Connect'
  ];

  const handleQuerySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQueryResponse(
      `LLM Analysis for ${inputSchema.ideaTitle}: The 11% drop-off between authorized and successful transactions is primarily driven by 3DS authentication timeouts and edge payment gateway latency. In Phase 2 (Months ${rawLLMResponse.schedules[1]?.months || '2-4'}), deploying adaptive fallback routing and local tokenization will recover an estimated ${formatCurr(Math.round(rawLLMResponse.grossVolume * 0.12))} in captured volume.`
    );
  };

  // 5 isometric bars data
  const funnelBars = [
    { label: 'Initiated Payments', value: rawLLMResponse.pipelineFunnel.initiated, heightPct: 88, dropoff: 'Base (100%)' },
    { label: 'Authorized Payments', value: rawLLMResponse.pipelineFunnel.authorized, heightPct: 74, dropoff: 'Drop-off: -16%' },
    { label: 'Successful Payments', value: rawLLMResponse.pipelineFunnel.successful, heightPct: 62, dropoff: 'Conversion: 89% | Drop-off: -11%' },
    { label: 'Payouts to Merchants', value: rawLLMResponse.pipelineFunnel.payouts, heightPct: 48, dropoff: 'Drop-off: -21%' },
    { label: 'Completed Transactions', value: rawLLMResponse.pipelineFunnel.completed, heightPct: 38, dropoff: 'Completed: 92%' }
  ];

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#1E293B] font-sans antialiased p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
      
      {/* Top Application Frame Container */}
      <div className="max-w-[1240px] w-full mx-auto space-y-6">
        
        {/* ========================================================================= */}
        {/* TOP NAVIGATION BAR (Matches reference UI exactly) */}
        {/* ========================================================================= */}
        <header className="bg-transparent flex flex-wrap items-center justify-between gap-4 pt-1 pb-2">
          
          {/* Brand Logo */}
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F97316] flex items-center justify-center shadow-sm">
              <div className="w-4 h-4 border-2 border-white rounded-[4px] flex items-center justify-center">
                <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
              </div>
            </div>
            <span className="font-extrabold text-xl tracking-tight text-[#1E293B] lowercase font-sans">
              zentra
            </span>
          </div>

          {/* Centered Navigation Pills */}
          <nav className="flex items-center bg-white/80 backdrop-blur-md px-2 py-1.5 rounded-full border border-slate-200/80 shadow-sm text-xs font-semibold">
            {navItems.map((item) => {
              const isActive = activeNav === item;
              return (
                <button
                  key={item}
                  onClick={() => {
                    setActiveNav(item);
                    if (item === 'Billing' || item === 'Reports') {
                      setShowSchedulesModal(true);
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-full transition duration-150 ${
                    isActive
                      ? 'bg-[#18181B] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </nav>

          {/* Right Action Icons & Avatar */}
          <div className="flex items-center space-x-3">
            
            {/* Pipeline Trace Trigger Button */}
            <button
              onClick={() => setShowPipelineTraceModal(true)}
              className="px-3 py-1.5 rounded-full bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-sm transition"
              title="Inspect ML Feature Model & REST LLM Payload"
            >
              <Cpu className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">ML ➔ LLM Trace</span>
            </button>

            {/* Configure Schema Trigger Button */}
            <button
              onClick={onOpenSchemaWizard}
              className="px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Configure Schema</span>
            </button>

            {/* Search Icon */}
            <button className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 shadow-sm transition">
              <Search className="w-4 h-4" />
            </button>

            {/* Notification Bell with Badge */}
            <div className="relative">
              <button className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 shadow-sm transition">
                <Bell className="w-4 h-4" />
              </button>
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#F97316]"></span>
            </div>

            {/* User Avatar */}
            <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-300 overflow-hidden flex items-center justify-center shadow-sm">
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
                alt="Executive User"
                className="w-full h-full object-cover"
                onError={(e) => {
                  // Fallback avatar if external image fails
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span className="text-[11px] font-bold text-amber-800">EM</span>
            </div>

          </div>

        </header>

        {/* ========================================================================= */}
        {/* SUBHEADER: "Overview", Filter Pills, "Add widget +" */}
        {/* ========================================================================= */}
        <section className="flex flex-wrap items-center justify-between gap-4 pt-1">
          
          <div className="flex items-center space-x-2.5">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#111827]">
              Overview
            </h1>
            <button 
              onClick={() => setShowSchedulesModal(true)}
              title="View LLM Generated Schedules"
              className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 shadow-sm transition"
            >
              <LinkIcon className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
              {inputSchema.ideaTitle}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs font-medium text-slate-600">
            {/* Date Range 1 */}
            <div className="bg-white border border-slate-200/90 rounded-full px-3 py-1.5 flex items-center gap-1.5 shadow-sm">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
              <span>Jan 01 – July 31</span>
              <ChevronDown className="w-3 h-3 text-slate-400 ml-0.5" />
            </div>

            <span className="text-slate-400 text-xs font-normal">compared to</span>

            {/* Date Range 2 */}
            <div className="bg-white border border-slate-200/90 rounded-full px-3 py-1.5 flex items-center gap-1.5 shadow-sm">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
              <span>Aug 01 – Dec 31</span>
              <ChevronDown className="w-3 h-3 text-slate-400 ml-0.5" />
            </div>

            {/* Interval Selector */}
            <div className="bg-white border border-slate-200/90 rounded-full px-3 py-1.5 flex items-center gap-1 shadow-sm">
              <span>Daily</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </div>

            {/* Add Widget Button */}
            <button 
              onClick={() => setShowSchedulesModal(true)}
              className="bg-white hover:bg-slate-50 border border-slate-200/90 rounded-full px-3 py-1.5 flex items-center gap-1 text-slate-700 font-semibold shadow-sm transition"
            >
              <span>Schedules & Plan</span>
              <Plus className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>

        </section>

        {/* ========================================================================= */}
        {/* ROW 1: PAYMENTS (ISOMETRIC FUNNEL) & GROSS VOLUME */}
        {/* ========================================================================= */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* Card 1: Payments Funnel (8 Cols) */}
          <div className="lg:col-span-8 bg-white rounded-3xl p-6 shadow-[0_4px_25px_rgba(0,0,0,0.03)] border border-slate-200/70 flex flex-col justify-between">
            
            <div>
              {/* Header */}
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-base font-bold text-[#111827]">Payments</h3>
                <button 
                  onClick={() => setShowPipelineTraceModal(true)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* 5 Column Metric Labels */}
              <div className="grid grid-cols-5 text-left mb-6 gap-2">
                {funnelBars.map((col, idx) => (
                  <div key={idx}>
                    <span className="text-[11px] font-medium text-slate-400 block leading-tight truncate">
                      {col.label}
                    </span>
                    <span className="text-xl font-bold font-mono text-[#111827] mt-1 block">
                      {col.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* 3D Isometric Slanted Diagonal-Hatched Bars Area */}
              <div className="relative h-44 w-full flex items-end justify-between px-2 pt-6">
                
                {/* Horizontal grid guide lines */}
                <div className="absolute inset-x-0 bottom-0 h-full flex flex-col justify-between pointer-events-none text-[10px] font-mono text-slate-300">
                  <div className="border-b border-slate-100 pb-0.5">70k</div>
                  <div className="border-b border-slate-100 pb-0.5">60k</div>
                  <div className="border-b border-slate-100 pb-0.5">50k</div>
                  <div className="border-b border-slate-100 pb-0.5">40k</div>
                  <div className="border-b border-slate-100 pb-0.5">30k</div>
                </div>

                {/* The 5 Isometric 3D Bars */}
                {funnelBars.map((bar, idx) => {
                  const isHovered = hoveredBarIndex === idx;
                  return (
                    <div
                      key={idx}
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      className="relative z-10 flex-1 flex flex-col items-center justify-end h-full px-2 cursor-pointer group"
                    >
                      {/* Interactive Tooltip shown over active bar */}
                      {isHovered && (
                        <div className="absolute -top-10 bg-white/95 backdrop-blur-md text-[#1E293B] border border-slate-200 text-[11px] font-semibold px-3 py-1 rounded-full shadow-lg whitespace-nowrap z-30 transition-all pointer-events-none flex items-center gap-1.5">
                          <span className="font-bold text-blue-600">{bar.value} transactions</span>
                          <span className="text-slate-400">|</span>
                          <span className="text-slate-600">{bar.dropoff}</span>
                        </div>
                      )}

                      {/* 3D Bar Structure with diagonal stripes */}
                      <div 
                        className={`w-full max-w-[90px] rounded-t-xl transition-all duration-300 relative overflow-hidden ${
                          isHovered 
                            ? 'bg-gradient-to-t from-blue-700 via-blue-600 to-blue-500 shadow-lg shadow-blue-500/25' 
                            : 'bg-gradient-to-t from-blue-600 via-blue-500 to-blue-400 opacity-90'
                        }`}
                        style={{ height: `${bar.heightPct}%` }}
                      >
                        {/* Diagonal Stripe Texture Overlay */}
                        <div className="absolute inset-0 stripe-pattern-isometric opacity-60"></div>
                        
                        {/* 3D Isometric Top Lip */}
                        <div className="absolute top-0 inset-x-0 h-3 bg-white/30 rounded-t-xl"></div>
                      </div>
                    </div>
                  );
                })}

              </div>
            </div>

            {/* Embedded Exploration Bar at Bottom of Card */}
            <div className="mt-6 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span className="flex items-center gap-1.5 text-blue-600">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  What would you like to explore next?
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </div>

              <form onSubmit={handleQuerySubmit} className="relative">
                <input
                  type="text"
                  value={interactiveQuery}
                  onChange={(e) => setInteractiveQuery(e.target.value)}
                  className="w-full bg-[#F4F6F9] border border-slate-200/90 rounded-2xl px-4 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500 shadow-inner font-sans"
                />
              </form>

              {queryResponse && (
                <div className="mt-3 p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-2xl text-xs text-blue-900 leading-relaxed animate-in fade-in">
                  <div className="font-bold flex items-center gap-1.5 mb-1 text-blue-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    Autonomous LLM Decision Directive
                  </div>
                  {queryResponse}
                </div>
              )}
            </div>

          </div>

          {/* Card 2: Gross Volume (4 Cols) */}
          <div className="lg:col-span-4 bg-white rounded-3xl p-6 shadow-[0_4px_25px_rgba(0,0,0,0.03)] border border-slate-200/70 flex flex-col justify-between">
            
            <div>
              {/* Header */}
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-base font-bold text-[#111827]">Gross Volume</h3>
                <button 
                  onClick={() => setShowSchedulesModal(true)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Big Bold Revenue & Growth Badge */}
              <div className="flex items-baseline space-x-3 mb-6">
                <span className="text-4xl font-extrabold tracking-tight text-[#111827] font-mono">
                  {formatCurr(rawLLMResponse.grossVolume)}
                </span>
                <span className="bg-emerald-100/80 text-emerald-700 text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                  ▲ {rawLLMResponse.grossVolumeGrowthPct}%
                </span>
              </div>

              {/* Three Segmented Progress Bars with Diagonal Hatch Stripes */}
              <div className="space-y-4">
                
                {/* 1. Online Payments (Green) */}
                <div>
                  <div className="flex justify-between text-xs font-medium text-slate-600 mb-1.5">
                    <span>Online Payments</span>
                    <span className="font-bold font-mono text-slate-900">
                      {formatCurr(rawLLMResponse.volumeBreakdown.onlinePayments)}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="h-full rounded-full stripe-pattern-green transition-all duration-500"
                      style={{ width: `${Math.round((rawLLMResponse.volumeBreakdown.onlinePayments / rawLLMResponse.grossVolume) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* 2. Subscriptions (Blue) */}
                <div>
                  <div className="flex justify-between text-xs font-medium text-slate-600 mb-1.5">
                    <span>Subscriptions</span>
                    <span className="font-bold font-mono text-slate-900">
                      {formatCurr(rawLLMResponse.volumeBreakdown.subscriptions)}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="h-full rounded-full stripe-pattern-blue transition-all duration-500"
                      style={{ width: `${Math.round((rawLLMResponse.volumeBreakdown.subscriptions / rawLLMResponse.grossVolume) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* 3. In-Store Sales / Services (Pink) */}
                <div>
                  <div className="flex justify-between text-xs font-medium text-slate-600 mb-1.5">
                    <span>In-Store Sales</span>
                    <span className="font-bold font-mono text-slate-900">
                      {formatCurr(rawLLMResponse.volumeBreakdown.inStoreOrServices)}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="h-full rounded-full stripe-pattern-pink transition-all duration-500"
                      style={{ width: `${Math.round((rawLLMResponse.volumeBreakdown.inStoreOrServices / rawLLMResponse.grossVolume) * 100)}%` }}
                    />
                  </div>
                </div>

              </div>
            </div>

            {/* Bottom Target Note */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex justify-between items-center text-xs text-slate-400">
              <span>Budget Cap: <strong className="text-slate-700 font-mono">{formatCurr(inputSchema.budget)}</strong></span>
              <span>Deadline: <strong className="text-slate-700">{inputSchema.timelineMonths} Mo</strong></span>
            </div>

          </div>

        </section>

        {/* ========================================================================= */}
        {/* ROW 2: RETENTION (PINK STEPPED CHART), TRANSACTIONS/CUSTOMERS, INSIGHTS */}
        {/* ========================================================================= */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
          
          {/* Card 3: Retention Stepped Line Chart (4 Cols) */}
          <div className="lg:col-span-4 bg-white rounded-3xl p-6 shadow-[0_4px_25px_rgba(0,0,0,0.03)] border border-slate-200/70 flex flex-col justify-between">
            
            <div>
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-base font-bold text-[#111827]">Retention</h3>
                <button className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition">
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Retention Floating Percentage Badge */}
              <div className="flex justify-center mb-1">
                <span className="bg-white border border-slate-200 text-xs font-bold text-slate-800 px-3 py-1 rounded-full shadow-sm">
                  {rawLLMResponse.retentionRate}%
                </span>
              </div>

              {/* Stepped / Stair-Step Line Chart in Hot Pink */}
              <div className="h-36 w-full relative pt-2">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 300 120" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="pinkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Vertical bar grid background lines */}
                  {[30, 80, 130, 180, 230, 280].map((x, i) => (
                    <line key={i} x1={x} y1="0" x2={x} y2="110" stroke="#F1F5F9" strokeWidth="1.5" />
                  ))}

                  {/* Filled area under the stepped path */}
                  <path
                    d="M 10 100 L 10 85 L 45 85 L 45 65 L 80 65 L 80 75 L 120 75 L 120 40 L 160 40 L 160 55 L 200 55 L 200 35 L 240 35 L 240 70 L 285 70 L 285 110 L 10 110 Z"
                    fill="url(#pinkFill)"
                  />

                  {/* Stepped Stroke Path */}
                  <path
                    d="M 10 85 L 45 85 L 45 65 L 80 65 L 80 75 L 120 75 L 120 40 L 160 40 L 160 55 L 200 55 L 200 35 L 240 35 L 240 70 L 285 70"
                    fill="none"
                    stroke="#E11D48"
                    strokeWidth="2.5"
                    strokeLinejoin="miter"
                  />
                </svg>

                {/* X-Axis Months */}
                <div className="flex justify-between text-[11px] text-slate-400 font-medium pt-2">
                  <span>Jan</span>
                  <span>Feb</span>
                  <span>Mar</span>
                  <span>Apr</span>
                  <span>May</span>
                  <span>Jun</span>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 flex justify-between">
              <span>Cohort Longevity</span>
              <span className="text-slate-700 font-semibold">Healthy B2B Benchmark</span>
            </div>

          </div>

          {/* Card 4: Transactions & Customers Dot Matrix (4 Cols) */}
          <div className="lg:col-span-4 bg-white rounded-3xl p-6 shadow-[0_4px_25px_rgba(0,0,0,0.03)] border border-slate-200/70 flex flex-col justify-between space-y-5">
            
            {/* Top Block: Transactions */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Transactions</h4>
                <button className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600">
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-3xl font-extrabold text-[#111827] font-mono">
                  {rawLLMResponse.transactions.total}
                </span>

                {/* Peak Badge & Green Dot Matrix Equalizer */}
                <div className="flex flex-col items-end space-y-1">
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                    Peak: {rawLLMResponse.transactions.peakDay}
                  </span>
                  
                  {/* Green Dot Matrix Columns */}
                  <div className="flex items-end gap-1 h-7">
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span></div>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-right text-slate-500 mt-1">
                vs last period <strong className="text-slate-800 font-mono">{rawLLMResponse.transactions.deltaVsLastPeriod}</strong>
              </div>
            </div>

            <div className="border-t border-slate-100"></div>

            {/* Bottom Block: Customers */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Customers</h4>
                <button className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600">
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-3xl font-extrabold text-[#111827] font-mono">
                  {rawLLMResponse.customers.total.toLocaleString()}
                </span>

                {/* Highest Badge & Blue Dot Matrix Equalizer */}
                <div className="flex flex-col items-end space-y-1">
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                    Highest: {rawLLMResponse.customers.highestDay}
                  </span>

                  {/* Blue Dot Matrix Columns */}
                  <div className="flex items-end gap-1 h-7">
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span></div>
                    <div className="flex flex-col gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-300"></span><span className="w-1.5 h-1.5 rounded-full bg-blue-300"></span></div>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-right text-slate-500 mt-1">
                vs last period <strong className="text-slate-800 font-mono">{rawLLMResponse.customers.deltaVsLastPeriod}</strong>
              </div>
            </div>

          </div>

          {/* Card 5: High-Aesthetic Gradient "Insights" Card (4 Cols) */}
          <div className="lg:col-span-4 rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between text-white bg-gradient-to-br from-[#1E40AF] via-[#2563EB] to-[#EA580C]">
            
            {/* Subtle decorative glow & noise texture */}
            <div className="absolute inset-0 bg-white/5 backdrop-blur-[2px] pointer-events-none"></div>
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-orange-400/30 rounded-full blur-2xl pointer-events-none"></div>

            <div className="relative z-10">
              
              {/* Frosted Glass Pill Badge: 💡 Insights */}
              <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-xs font-semibold text-white/95 border border-white/20 shadow-sm mb-4">
                <span>💡</span>
                <span>Insights</span>
              </div>

              {/* Huge Bold Percentage */}
              <div className="text-5xl font-black font-mono tracking-tight text-white mb-3">
                {rawLLMResponse.executiveInsight.highlightPercentage}%
              </div>

              {/* Insight Body Text */}
              <p className="text-xs text-white/95 leading-relaxed font-normal">
                {rawLLMResponse.executiveInsight.summary} {rawLLMResponse.executiveInsight.impactAnalysis}
              </p>

            </div>

            {/* Bottom Slider / Progress Indicator */}
            <div className="relative z-10 pt-5 mt-4">
              <div className="w-full h-1.5 bg-white/25 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white rounded-full transition-all duration-500"
                  style={{ width: `${rawLLMResponse.executiveInsight.highlightPercentage}%` }}
                />
              </div>
            </div>

          </div>

        </section>

      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: SCHEDULES & DETAILED BUSINESS MILESTONE TIMELINE */}
      {/* ========================================================================= */}
      {showSchedulesModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-start border-b border-slate-100 pb-4 mb-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 font-mono">
                  Autonomous LLM Scheduled Execution
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                  Milestone Schedules for {inputSchema.ideaTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Budget Cap: {formatCurr(inputSchema.budget)} • Horizon: {inputSchema.timelineMonths} Months
                </p>
              </div>
              <button 
                onClick={() => setShowSchedulesModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {rawLLMResponse.schedules.map((schedule, idx) => (
                <div key={idx} className="bg-slate-50 rounded-2xl p-5 border border-slate-200/80">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-bold text-slate-900">{schedule.phaseTitle}</span>
                    <span className="text-xs font-mono font-bold bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full">
                      {schedule.months} • {formatCurr(schedule.budgetShare)}
                    </span>
                  </div>
                  <ul className="space-y-1.5 mt-3 text-xs text-slate-600">
                    {schedule.coreMilestones.map((milestone, mIdx) => (
                      <li key={mIdx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{milestone}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setShowSchedulesModal(false)}
                className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition"
              >
                Close Schedules
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ML + LLM PIPELINE TELEMETRY TRACE */}
      {/* ========================================================================= */}
      {showPipelineTraceModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B0F19] text-slate-200 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-800 font-mono">
            <div className="flex justify-between items-start border-b border-slate-800 pb-4 mb-6">
              <div>
                <span className="text-xs font-bold text-cyan-400">REST API & ML TELEMETRY TRACE</span>
                <h2 className="text-lg font-bold text-white mt-1">
                  Machine Learning Model ➔ LLM REST Dispatch
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  End-to-end payload verification, ML feature extraction weights & JSON response validation
                </p>
              </div>
              <button 
                onClick={() => setShowPipelineTraceModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 text-xs">
              
              {/* Step 1: Input Schema */}
              <div>
                <div className="flex justify-between text-slate-400 font-bold mb-1.5">
                  <span className="text-amber-400">1. INPUT SCHEMA MAPPING</span>
                  <span>status: 200 OK</span>
                </div>
                <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-300 overflow-x-auto">
                  {JSON.stringify(inputSchema, null, 2)}
                </pre>
              </div>

              {/* Step 2: ML Model Feature Extractor */}
              <div>
                <div className="flex justify-between text-slate-400 font-bold mb-1.5">
                  <span className="text-cyan-400">2. ML MODEL FEATURE VECTOR & HEURISTICS</span>
                  <span>weights: computed</span>
                </div>
                <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-cyan-300 overflow-x-auto">
                  {JSON.stringify(mlFeatures, null, 2)}
                </pre>
              </div>

              {/* Step 3: REST Request to LLM */}
              <div>
                <div className="flex justify-between text-slate-400 font-bold mb-1.5">
                  <span className="text-purple-400">3. REST PAYLOAD TO LLM (Strict JSON Object Mode)</span>
                  <span>endpoint: {llmRestRequest.endpoint}</span>
                </div>
                <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-purple-200 overflow-x-auto max-h-48">
                  {JSON.stringify(llmRestRequest.body, null, 2)}
                </pre>
              </div>

              {/* Step 4: Structured LLM Output */}
              <div>
                <div className="flex justify-between text-slate-400 font-bold mb-1.5">
                  <span className="text-emerald-400">4. VALIDATED LLM STRUCTURED RESPONSE</span>
                  <span>schema valid: ✓ true</span>
                </div>
                <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-emerald-300 overflow-x-auto max-h-48">
                  {JSON.stringify(rawLLMResponse, null, 2)}
                </pre>
              </div>

            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowPipelineTraceModal(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition"
              >
                Close Telemetry Trace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="text-center text-xs text-slate-400 mt-8 font-medium">
        Zentra Enterprise Business Architecture Platform • Machine Learning ➔ LLM Pipeline v4.2
      </footer>

    </div>
  );
};
