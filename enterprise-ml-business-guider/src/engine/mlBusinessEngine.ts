import { 
  BusinessInputs, 
  BusinessPlanEvaluation, 
  DepartmentSummary, 
  Milestone, 
  InfraSpecification, 
  FinancialMetricTimeline, 
  ComplianceItem,
  RoleAllocation
} from '../types';
import { INDUSTRY_BENCHMARKS, DEPLOYMENT_BENCHMARKS, TARGET_MARKET_BENCHMARKS } from '../constants/industries';
import { runMonteCarloSimulation } from './monteCarlo';

export function evaluateBusinessPlan(inputs: BusinessInputs): BusinessPlanEvaluation {
  const {
    budget,
    timelineMonths,
    industry,
    deploymentModel,
    riskProfile,
    targetMarket,
    expectedUserBase,
    useProprietaryModel
  } = inputs;

  const indBenchmark = INDUSTRY_BENCHMARKS[industry];
  const depBenchmark = DEPLOYMENT_BENCHMARKS[deploymentModel];
  const mktBenchmark = TARGET_MARKET_BENCHMARKS[targetMarket];

  // 1. BUDGET ALLOCATION ARCHITECTURE
  // Enterprise ML ventures split budget into:
  // - Talent / Payroll (45% - 60%)
  // - ML Compute & Infrastructure (18% - 30%)
  // - Legal, Regulatory & Compliance (5% - 12%)
  // - Sales, Marketing & GTM (12% - 22%)
  // - Working Capital Reserve (5% - 15%)

  let talentShare = 0.52;
  let infraShare = 0.22;
  let complianceShare = 0.08;
  let gtmShare = 0.12;
  let reserveShare = 0.06;

  if (indBenchmark.computeIntensity === 'Extremely High' || useProprietaryModel) {
    infraShare += 0.08;
    talentShare -= 0.04;
    gtmShare -= 0.04;
  }
  if (indBenchmark.regulatoryLevel === 'Extreme') {
    complianceShare += 0.04;
    reserveShare -= 0.02;
    gtmShare -= 0.02;
  }
  if (riskProfile === 'conservative') {
    reserveShare += 0.06;
    gtmShare -= 0.03;
    talentShare -= 0.03;
  } else if (riskProfile === 'aggressive') {
    gtmShare += 0.06;
    reserveShare -= 0.03;
    talentShare -= 0.03;
  }

  const talentBudget = budget * talentShare;
  const infraBudget = budget * infraShare;
  const complianceBudget = budget * complianceShare;
  const gtmBudget = budget * gtmShare;

  // 2. DYNAMIC HEADCOUNT & ORGANOGRAM ALLOCATION
  // We dynamically adjust headcounts based on talentBudget and timeline
  const monthlyTalentAvailable = talentBudget / timelineMonths;
  
  // Base annual compensation benchmarks for tier-1 enterprise ML roles
  const salaryMap = {
    exec: 220000,
    aiLead: 195000,
    aiScientist: 165000,
    mlOps: 155000,
    dataEng: 140000,
    fullstack: 135000,
    solutionsArch: 160000,
    salesExec: 130000,
    complianceOfficer: 145000,
    qaEval: 115000
  };

  // Convert annual salary to monthly cost with 20% benefits/taxes overhead
  const monthlyCost = (annual: number) => (annual * 1.20) / 12;

  const generatedRoles: RoleAllocation[] = [];

  // Core Leadership
  generatedRoles.push({
    id: 'role-1',
    title: 'Chief Technology Officer / AI Director',
    department: 'Leadership',
    baseSalary: salaryMap.exec,
    count: 1,
    hiringMonth: 1,
    description: 'Technical vision, model IP architecture, enterprise stakeholder alignment.',
    seniority: 'Executive'
  });

  // AI & Research Dept
  const aiScientistCount = Math.max(1, Math.floor(monthlyTalentAvailable * 0.32 / monthlyCost(salaryMap.aiScientist)));
  generatedRoles.push({
    id: 'role-2',
    title: 'Lead AI & Foundation Model Scientist',
    department: 'AI & Research',
    baseSalary: salaryMap.aiLead,
    count: 1,
    hiringMonth: 1,
    description: 'Loss function design, multi-modal fine-tuning, benchmark evaluation pipelines.',
    seniority: 'Principal'
  });

  if (aiScientistCount > 1) {
    generatedRoles.push({
      id: 'role-3',
      title: 'Senior ML Research Engineer',
      department: 'AI & Research',
      baseSalary: salaryMap.aiScientist,
      count: aiScientistCount - 1,
      hiringMonth: Math.min(2, timelineMonths),
      description: 'Domain-adaptation, LoRA/PEFT pipelines, latency and quantization tuning.',
      seniority: 'Senior'
    });
  }

  // Engineering & MLOps
  const engCount = Math.max(1, Math.floor(monthlyTalentAvailable * 0.28 / monthlyCost(salaryMap.mlOps)));
  generatedRoles.push({
    id: 'role-4',
    title: 'Principal MLOps & Distributed Infra Engineer',
    department: 'Engineering',
    baseSalary: salaryMap.mlOps,
    count: 1,
    hiringMonth: 1,
    description: 'Kubernetes/vLLM orchestration, auto-scaling GPU inference clusters, zero-downtime rollouts.',
    seniority: 'Lead'
  });

  if (engCount > 1) {
    generatedRoles.push({
      id: 'role-5',
      title: 'Senior Data Platform & Pipeline Engineer',
      department: 'Engineering',
      baseSalary: salaryMap.dataEng,
      count: Math.ceil(engCount * 0.5),
      hiringMonth: Math.min(3, timelineMonths),
      description: 'High-throughput data ingestion, vector index indexing, deduplication pipelines.',
      seniority: 'Senior'
    });
    generatedRoles.push({
      id: 'role-6',
      title: 'Enterprise Full-Stack & Integration Engineer',
      department: 'Engineering',
      baseSalary: salaryMap.fullstack,
      count: Math.max(1, engCount - 1 - Math.ceil(engCount * 0.5)),
      hiringMonth: Math.min(4, timelineMonths),
      description: 'Client dashboard, RBAC enterprise authentication, REST/gRPC gateways.',
      seniority: 'Mid'
    });
  }

  // Product & Solutions
  if (budget >= 300000 && timelineMonths >= 6) {
    generatedRoles.push({
      id: 'role-7',
      title: 'Enterprise Solutions Architect',
      department: 'Product & Design',
      baseSalary: salaryMap.solutionsArch,
      count: Math.max(1, Math.floor(budget / 1500000)),
      hiringMonth: Math.max(2, Math.floor(timelineMonths * 0.3)),
      description: 'Customer VPC security auditing, client integration specs, proof-of-concept delivery.',
      seniority: 'Senior'
    });
  }

  // Sales & GTM
  const salesCount = Math.max(1, Math.floor(gtmBudget / (timelineMonths * monthlyCost(salaryMap.salesExec))));
  generatedRoles.push({
    id: 'role-8',
    title: 'Enterprise Account Executive (AI Solutions)',
    department: 'Sales & Marketing',
    baseSalary: salaryMap.salesExec,
    count: Math.min(salesCount, 6),
    hiringMonth: Math.max(3, Math.floor(timelineMonths * 0.4)),
    description: 'Fortune 500 outbound sales, RFP defense, contract negotiations, customer success.',
    seniority: 'Senior'
  });

  // Legal & Regulatory GRC
  if (indBenchmark.regulatoryLevel === 'Extreme' || indBenchmark.regulatoryLevel === 'High' || budget >= 500000) {
    generatedRoles.push({
      id: 'role-9',
      title: 'AI Governance & Compliance Lead',
      department: 'Legal & Compliance',
      baseSalary: salaryMap.complianceOfficer,
      count: 1,
      hiringMonth: 2,
      description: 'EU AI Act conformity assessments, SOC2 Type II audit readiness, data privacy.',
      seniority: 'Lead'
    });
  }

  // Group into departments
  const departmentNames: Array<RoleAllocation['department']> = [
    'Leadership',
    'AI & Research',
    'Engineering',
    'Product & Design',
    'Sales & Marketing',
    'Legal & Compliance'
  ];

  const departments: DepartmentSummary[] = departmentNames.map(deptName => {
    const deptRoles = generatedRoles.filter(r => r.department === deptName);
    const headcount = deptRoles.reduce((sum, r) => sum + r.count, 0);
    const annualCost = deptRoles.reduce((sum, r) => sum + (r.baseSalary * 1.20 * r.count), 0);
    return {
      name: deptName,
      headcount,
      annualCost,
      percentageOfBudget: budget > 0 ? Math.round(((annualCost * (timelineMonths / 12)) / budget) * 100) : 0,
      roles: deptRoles
    };
  }).filter(d => d.headcount > 0);

  const totalHeadcount = departments.reduce((sum, d) => sum + d.headcount, 0);

  // 3. INFRASTRUCTURE & TOKENOMICS SIZING
  let gpuType = 'NVIDIA L40S (48GB)';
  let gpuHourlyRate = 1.85;
  let requiredGpuCount = 2;

  if (indBenchmark.computeIntensity === 'Extremely High' || useProprietaryModel) {
    gpuType = 'NVIDIA H100 SXM5 (80GB Tensor Core)';
    gpuHourlyRate = 3.95;
    requiredGpuCount = Math.max(4, Math.min(32, Math.floor(infraBudget / (timelineMonths * 720 * gpuHourlyRate * 0.6))));
  } else if (indBenchmark.computeIntensity === 'High') {
    gpuType = 'NVIDIA A100 (80GB PCIe)';
    gpuHourlyRate = 2.40;
    requiredGpuCount = Math.max(2, Math.min(16, Math.floor(infraBudget / (timelineMonths * 720 * gpuHourlyRate * 0.65))));
  } else {
    requiredGpuCount = Math.max(1, Math.min(8, Math.floor(infraBudget / (timelineMonths * 720 * gpuHourlyRate * 0.7))));
  }

  const trainingHoursTotal = Math.round(requiredGpuCount * (useProprietaryModel ? 450 : 180));
  const monthlyInferenceHours = Math.round(requiredGpuCount * 720 * 0.75); // 75% active duty
  const monthlyGpuCost = Math.round(monthlyInferenceHours * gpuHourlyRate);
  const monthlyStorageCost = Math.round(Math.min(5000, 350 + (expectedUserBase * 0.08)));
  const monthlyVectorDbCost = Math.round(Math.min(6000, 450 + (expectedUserBase * 0.12)));
  const monthlyBandwidthCost = Math.round(250 + (expectedUserBase * 0.04));

  const totalInfraCostTimeline = (monthlyGpuCost + monthlyStorageCost + monthlyVectorDbCost + monthlyBandwidthCost) * timelineMonths;

  let recommendedCloudProvider = 'AWS Bedrock + Dedicated EC2 p5.48xlarge Clusters';
  if (deploymentModel === 'on_premise') {
    recommendedCloudProvider = 'NVIDIA DGX Station / Dell PowerEdge XE9680 Certified On-Prem';
  } else if (deploymentModel === 'private_vpc') {
    recommendedCloudProvider = 'GCP Vertex AI Private Service Connect Enclaves';
  } else if (budget < 150000) {
    recommendedCloudProvider = 'Lambda Labs Cloud GPU + Pinecone Serverless Vector DB';
  }

  const infra: InfraSpecification = {
    gpuType,
    gpuCount: requiredGpuCount,
    trainingHoursTotal,
    monthlyInferenceHours,
    monthlyGpuCost,
    monthlyStorageCost,
    monthlyVectorDbCost,
    monthlyBandwidthCost,
    totalInfraCostTimeline,
    recommendedCloudProvider,
    tokenomicsEstimates: {
      monthlyInputTokensM: Math.round(expectedUserBase * 1.8),
      monthlyOutputTokensM: Math.round(expectedUserBase * 0.9),
      costPerMillionTokens: useProprietaryModel ? 1.45 : 0.85
    }
  };

  // 4. DYNAMIC MILESTONE ROADMAP
  const phase1Months = Math.max(1, Math.round(timelineMonths * 0.22));
  const phase2Months = Math.max(1, Math.round(timelineMonths * 0.24));
  const phase3Months = Math.max(1, Math.round(timelineMonths * 0.20));
  const phase4Months = Math.max(1, Math.round(timelineMonths * 0.20));
  const phase5Months = Math.max(1, timelineMonths - (phase1Months + phase2Months + phase3Months + phase4Months));

  const milestones: Milestone[] = [
    {
      id: 'ms-1',
      name: 'Synthetic Data Curation & Model Baseline MVP',
      phase: 'Phase 1: Architecture & Prototyping',
      startMonth: 1,
      endMonth: phase1Months,
      status: 'Gate Check',
      deliverables: [
        'Curate & scrub high-fidelity domain dataset',
        'Deploy baseline model benchmark on EvalSuite',
        'Architect secure vLLM / TensorRT inference pipeline',
        'Complete preliminary latency & memory profiler'
      ],
      budgetAllocated: Math.round(budget * 0.18),
      kpis: ['F1 / MMLU domain score >= 84%', 'P95 latency <= 120ms', 'Zero memory leak stability']
    },
    {
      id: 'ms-2',
      name: 'Alpha Pilot with Design Partner Enterprises',
      phase: 'Phase 2: Alpha Testing & Security Isolation',
      startMonth: phase1Months + 1,
      endMonth: phase1Months + phase2Months,
      status: 'Critical Path',
      deliverables: [
        'Onboard 3-5 Fortune 500 alpha design partners',
        'Implement tenant-isolated vector indexes & RBAC',
        'Establish automated evaluation & regression test harness',
        'Model fine-tuning iteration cycle 2'
      ],
      budgetAllocated: Math.round(budget * 0.22),
      kpis: ['Client CSAT score >= 4.5/5', 'Hallucination rate < 0.8%', 'Weekly active pilot usage > 75%']
    },
    {
      id: 'ms-3',
      name: 'Regulatory GRC & SOC2 Type II Certification',
      phase: 'Phase 3: Hardening & Compliance Audits',
      startMonth: phase1Months + phase2Months + 1,
      endMonth: phase1Months + phase2Months + phase3Months,
      status: 'Gate Check',
      deliverables: [
        'Complete SOC2 Type II third-party penetration audit',
        'Formalize EU AI Act Technical Documentation File',
        'Implement automated red-teaming adversarial guardrails',
        'Obtain ISO 27001 / HIPAA conformance letter'
      ],
      budgetAllocated: Math.round(budget * 0.16),
      kpis: ['Zero High/Critical pen-test vulnerabilities', '100% audit evidence sign-off', 'SLA uptime >= 99.95%']
    },
    {
      id: 'ms-4',
      name: 'Commercial GTM & Enterprise General Availability',
      phase: 'Phase 4: Commercial Launch',
      startMonth: phase1Months + phase2Months + phase3Months + 1,
      endMonth: phase1Months + phase2Months + phase3Months + phase4Months,
      status: 'Critical Path',
      deliverables: [
        'Public enterprise product launch & PR campaign',
        'Scale outbound sales SDR & Account Executive pipeline',
        'Deploy multi-region auto-scaling Kubernetes cluster',
        'Publish validated customer ROI case study whitepaper'
      ],
      budgetAllocated: Math.round(budget * 0.28),
      kpis: ['Convert >= 60% of pilots to paid multi-year contracts', '$500k+ Pipeline ARR', 'Customer payback < 11 months']
    },
    {
      id: 'ms-5',
      name: 'Ecosystem Expansion & Multi-Tenant Scale',
      phase: 'Phase 5: Enterprise Scaling & Expansion',
      startMonth: timelineMonths - phase5Months + 1,
      endMonth: timelineMonths,
      status: 'Standard',
      deliverables: [
        'Roll out self-service developer API & SDK marketplace',
        'Enable edge micro-model distillation for offline workloads',
        'Expand GTM to EMEA & APAC jurisdictions',
        'Achieve cash-flow break-even or Series A/B metrics'
      ],
      budgetAllocated: Math.round(budget * 0.16),
      kpis: ['Net Revenue Retention (NRR) > 125%', 'Gross Margin > 80%', 'Rule of 40 compliant growth']
    }
  ];

  // 5. MONTH-BY-MONTH FINANCIAL TIMELINE & RUNWAY
  const monthlyTalentSpend = departments.reduce((sum, d) => sum + (d.annualCost / 12), 0);
  const monthlyTotalOpEx = monthlyTalentSpend + (totalInfraCostTimeline / timelineMonths) + (gtmBudget / timelineMonths * 0.7);
  const initialCapEx = Math.round(budget * 0.12 * depBenchmark.capexMultiplier);
  
  const financialTimeline: FinancialMetricTimeline[] = [];
  let currentCash = budget - initialCapEx;
  let cumulativeSpend = initialCapEx;
  let currentClients = 0;
  let breakevenMonth: number | null = null;
  const effectiveAcv = indBenchmark.typicalAcv * mktBenchmark.acvMultiplier;

  // Monthly revenue ramp
  const salesStartMonth = Math.min(timelineMonths, phase1Months + phase2Months);
  const monthlyRevenueGrowthRate = (effectiveAcv / 12) * (targetMarket === 'enterprise_fortune500' ? 0.8 : 1.4);

  for (let m = 1; m <= timelineMonths; m++) {
    // Dynamic hiring ramp factor (more roles active as months advance)
    const rampFactor = Math.min(1.0, 0.45 + (m / timelineMonths) * 0.55);
    const mOpEx = Math.round(monthlyTotalOpEx * rampFactor);
    const mCapEx = m === 1 ? initialCapEx : Math.round(initialCapEx * 0.05 * (m % 6 === 0 ? 1 : 0));
    
    // Revenue calculations
    let mRevenue = 0;
    if (m >= salesStartMonth) {
      const activeSalesMonths = m - salesStartMonth + 1;
      const clientAddition = Math.max(0.2, (activeSalesMonths * 0.35) * (riskProfile === 'aggressive' ? 1.3 : 1.0));
      currentClients = Math.round(currentClients + clientAddition);
      mRevenue = Math.round((currentClients * effectiveAcv) / 12);
    }

    const monthSpend = mOpEx + (m === 1 ? 0 : mCapEx);
    cumulativeSpend += monthSpend;
    const netFlow = mRevenue - monthSpend;
    currentCash += netFlow;

    if (netFlow > 0 && breakevenMonth === null) {
      breakevenMonth = m;
    }

    const activeHeadcount = Math.min(totalHeadcount, Math.max(2, Math.round(totalHeadcount * rampFactor)));

    financialTimeline.push({
      month: m,
      capex: mCapEx,
      opex: mOpEx,
      totalSpend: monthSpend,
      cumulativeSpend,
      cashRemaining: Math.max(0, Math.round(currentCash)),
      projectedRevenue: mRevenue,
      activeEnterpriseClients: currentClients,
      headcount: activeHeadcount
    });
  }

  const projectedArrEnd = (financialTimeline[financialTimeline.length - 1]?.projectedRevenue || 0) * 12;
  const runwayMonths = monthlyTotalOpEx > 0 ? Math.min(60, Number((budget / monthlyTotalOpEx).toFixed(1))) : 60;
  const burnRateMonthly = Math.round(monthlyTotalOpEx);

  // 6. UNIT ECONOMICS
  const grossMarginProjected = Math.max(50, Math.min(94, Math.round(indBenchmark.grossMarginPct + depBenchmark.marginAdjustment)));
  const cacProjected = Math.round(mktBenchmark.cacEstimate * (riskProfile === 'aggressive' ? 1.25 : 0.95));
  const ltvProjected = Math.round((effectiveAcv * (grossMarginProjected / 100)) / (mktBenchmark.churnRateAnnual / 100));
  const ltvCacRatio = cacProjected > 0 ? Number((ltvProjected / cacProjected).toFixed(1)) : 4.0;

  // 7. COMPLIANCE & GOVERNANCE MATRIX
  const compliance: ComplianceItem[] = [
    {
      id: 'comp-1',
      standard: 'EU Artificial Intelligence Act (Regulation 2024/1689)',
      requirement: indBenchmark.regulatoryLevel === 'Extreme' ? 'Conformity Assessment & Post-Market Surveillance' : 'Transparency & Systemic Risk Disclosures',
      status: 'Mandatory',
      estimatedCost: indBenchmark.regulatoryLevel === 'Extreme' ? 45000 : 18000,
      timelineWeeks: 12,
      euAiActClassification: indBenchmark.regulatoryLevel === 'Extreme' ? 'High Risk' : 'General Purpose AI (Systemic)'
    },
    {
      id: 'comp-2',
      standard: 'AICPA SOC2 Type II (Security, Availability & Confidentiality)',
      requirement: 'Continuous telemetry audit, automated evidence collectors, encrypted tenant VPC',
      status: 'Mandatory',
      estimatedCost: 32000,
      timelineWeeks: 16,
      euAiActClassification: 'Minimal Risk'
    },
    {
      id: 'comp-3',
      standard: 'ISO/IEC 42001 (Artificial Intelligence Management System)',
      requirement: 'AI governance board, bias mitigation, explainability audit, model risk management',
      status: budget >= 750000 ? 'Mandatory' : 'Recommended',
      estimatedCost: 28000,
      timelineWeeks: 14,
      euAiActClassification: 'High Risk'
    },
    {
      id: 'comp-4',
      standard: 'NIST AI Risk Management Framework (AI RMF 1.0)',
      requirement: 'Govern, Map, Measure, Manage operational playbooks for adversarial prompt security',
      status: 'Mandatory',
      estimatedCost: 14000,
      timelineWeeks: 8,
      euAiActClassification: 'Minimal Risk'
    }
  ];

  if (industry === 'healthcare_ai') {
    compliance.push({
      id: 'comp-5',
      standard: 'HIPAA & FDA 510(k) Pre-Market Clearance',
      requirement: 'PHI de-identification pipeline, clinical software validation dossier',
      status: 'Mandatory',
      estimatedCost: 85000,
      timelineWeeks: 28,
      euAiActClassification: 'High Risk'
    });
  }

  // 8. SCORING & FEASIBILITY ENGINE
  // Calculate rigorous feasibility scores based on budget-to-timeline realism
  let feasibilityScore = 88;
  const fatalRedFlags: string[] = [];
  const strategicRecommendations: string[] = [];

  // Budget checks
  const minRequiredBudget = timelineMonths * 12000;
  if (budget < minRequiredBudget) {
    feasibilityScore -= 28;
    fatalRedFlags.push(`Critically undercapitalized: $${budget.toLocaleString()} is insufficient for a ${timelineMonths}-month enterprise ML lifecycle. Minimum recommended runway is $${minRequiredBudget.toLocaleString()}.`);
  } else if (budget < minRequiredBudget * 1.5) {
    feasibilityScore -= 12;
    strategicRecommendations.push('Capital cushion is tight: prioritize serverless inference and delay custom pre-training until after initial design partner revenue.');
  }

  // Timeline checks
  if (indBenchmark.regulatoryLevel === 'Extreme' && timelineMonths < 12) {
    feasibilityScore -= 22;
    fatalRedFlags.push(`Timeline compression violation: Clinical/High-Risk compliance in ${indBenchmark.name} requires at least 12-18 months. Target timeline of ${timelineMonths} months risks audit failure.`);
  }

  if (deploymentModel === 'on_premise' && timelineMonths < 9) {
    feasibilityScore -= 15;
    fatalRedFlags.push('On-premise enterprise deployments require minimum 9 months for hardware staging, SOC audits, and procurement clearances.');
  }

  if (useProprietaryModel && budget < 500000) {
    feasibilityScore -= 14;
    strategicRecommendations.push('Training proprietary foundation models from scratch requires significant GPU capital. Consider parameter-efficient fine-tuning (QLoRA) on open weights (e.g. Llama-3, DeepSeek) to reduce compute burn by 80%.');
  }

  feasibilityScore = Math.max(20, Math.min(99, feasibilityScore));
  const aiReadinessScore = Math.min(98, Math.round(75 + (budget > 1000000 ? 15 : budget / 100000)));
  const capitalEfficiencyScore = Math.min(96, Math.round((ltvCacRatio * 15) + (grossMarginProjected * 0.3)));
  const timeFeasibilityScore = Math.min(95, Math.round(Math.max(30, 100 - (fatalRedFlags.length * 25))));

  // Strategic recommendations
  if (ltvCacRatio > 4.5) {
    strategicRecommendations.push(`Exceptional LTV:CAC ratio (${ltvCacRatio}x). The business model is highly investable and primed for accelerated venture/growth equity rounds.`);
  }
  strategicRecommendations.push(`Implement multi-tenant GPU memory pooling (vLLM continuous batching) to sustain ${grossMarginProjected}% gross margins at scale.`);
  strategicRecommendations.push(`Structure early Fortune 500 contracts with paid POC milestone payments ($25k-$50k each) to offset Phase 1-2 burn rate.`);

  // 9. BUSINESS MODEL CANVAS (ENTERPRISE 9-BOX)
  const canvas = {
    problem: {
      title: 'Problem & Market Pain',
      description: 'Critical business bottlenecks addressed',
      items: [
        `High cost and 60-80% failure rate of internal enterprise ML prototyping in ${indBenchmark.category}`,
        'Strict regulatory mandates (EU AI Act, SOC2) blocking production deployment of generative models',
        'Sub-optimal inference latencies and unpredictable GPU token spending spiral',
        'Fragmented data silos preventing context-rich domain intelligence'
      ]
    },
    solution: {
      title: 'ML Solution & Core IP',
      description: 'Proprietary technological architecture',
      items: [
        `${indBenchmark.defaultModelArchitecture} engineered for enterprise precision`,
        `${depBenchmark.name} ensuring zero tenant data co-mingling`,
        'Automated deterministic guardrails eliminating hallucination and drift',
        'Turnkey REST/gRPC & Python SDK for 4-line enterprise integration'
      ]
    },
    valueProp: {
      title: 'Unique Value Proposition',
      description: 'Quantifiable ROI delivered to buyers',
      items: [
        indBenchmark.valueProposition,
        'Enterprise SLA guaranteeing 99.95% uptime and sub-100ms latency',
        'Full IP indemnity and auditable model provenance log',
        '3.5x to 7.8x verified ROI within 90 days of production cutover'
      ]
    },
    customerSegments: {
      title: 'Target Customer Segments',
      description: 'Ideal Customer Profile (ICP)',
      items: [
        `${mktBenchmark.name} requiring high-assurance AI automation`,
        'Chief Information Officers & Chief AI Officers seeking turnkey enterprise governance',
        'VP of Engineering looking to replace fragile in-house LLM wrappers',
        'Heads of Compliance & Risk demanding verified audit trails'
      ]
    },
    channels: {
      title: 'GTM & Distribution Channels',
      description: 'How customers are acquired and expanded',
      items: [
        'Direct Enterprise Account Executives (Outbound ABM targeting Fortune 1000)',
        'Cloud Marketplace co-sell listings (AWS Marketplace, Azure Marketplace, GCP Cloud Catalog)',
        'Strategic Systems Integrators (Deloitte, Accenture, Slalom partner ecosystem)',
        'Quarterly AI Thought Leadership & Benchmark Whitepaper releases'
      ]
    },
    revenueStreams: {
      title: 'Revenue Streams & Pricing Model',
      description: 'Contract structures and monetization',
      items: [
        `Annual Enterprise Platform Subscription (ACV avg: $${effectiveAcv.toLocaleString()})`,
        'Tiered token / compute inference overage billing ($/1M tokens or $/GPU-hour)',
        'Professional services & custom enterprise connector onboarding ($25k - $75k one-off)',
        'High-Availability Dedicated VPC Enclave premium (+25% uplift)'
      ]
    },
    costStructure: {
      title: 'Cost Structure (CapEx & OpEx)',
      description: 'Primary operational expenditure drivers',
      items: [
        `Core Engineering & Research Talent ($${Math.round(monthlyTalentSpend * 12).toLocaleString()} annualized)`,
        `GPU Compute Cluster (${gpuType}) & Cloud Telemetry ($${totalInfraCostTimeline.toLocaleString()} total)`,
        `SOC2 Type II, EU AI Act & Regulatory Audits ($${complianceBudget.toLocaleString()})`,
        `Enterprise Sales Pipeline & Field Marketing ($${gtmBudget.toLocaleString()})`
      ]
    },
    keyMetrics: {
      title: 'Key Operational & Financial Metrics',
      description: 'North Star indicators of venture health',
      items: [
        `Annual Recurring Revenue (Projected End: $${projectedArrEnd.toLocaleString()})`,
        `Gross Margin target: ${grossMarginProjected}%`,
        `LTV:CAC Ratio: ${ltvCacRatio}x (LTV: $${ltvProjected.toLocaleString()} vs CAC: $${cacProjected.toLocaleString()})`,
        'Model Accuracy / Benchmark F1 Score >= 94.2%',
        'Net Revenue Retention (NRR) target >= 128%'
      ]
    },
    unfairAdvantage: {
      title: 'Unfair Advantage & Moat',
      description: 'Defensible barriers to entry',
      items: [
        'Proprietary fine-tuning dataset with deep domain-specific annotations',
        'Patent-pending low-latency speculative decoding & routing engine',
        'Pre-cleared regulatory documentation shortening customer sales cycle by 5 months',
        'Exclusive partnerships with leading vertical data providers'
      ]
    }
  };

  // 10. RUN MONTE CARLO PROBABILISTIC SIMULATION (1,000 RUNS)
  const monteCarlo = runMonteCarloSimulation(
    budget,
    timelineMonths,
    burnRateMonthly,
    monthlyRevenueGrowthRate,
    effectiveAcv,
    1000
  );

  return {
    feasibilityScore,
    aiReadinessScore,
    capitalEfficiencyScore,
    timeFeasibilityScore,
    runwayMonths,
    burnRateMonthly,
    breakevenMonth,
    projectedArrEnd,
    grossMarginProjected,
    cacProjected,
    ltvProjected,
    ltvCacRatio,
    departments,
    milestones,
    infra,
    financialTimeline,
    monteCarlo,
    compliance,
    canvas,
    strategicRecommendations,
    fatalRedFlags
  };
}
