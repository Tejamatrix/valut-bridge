export type IndustryType = 
  | 'enterprise_rag'
  | 'healthcare_ai'
  | 'fintech_risk'
  | 'computer_vision'
  | 'cybersecurity_ai'
  | 'autonomous_robotics'
  | 'legal_contract_ai'
  | 'ecommerce_recsys';

export type DeploymentModel = 
  | 'saas_cloud'
  | 'private_vpc'
  | 'on_premise'
  | 'edge_hybrid';

export type RiskProfile = 'conservative' | 'balanced' | 'aggressive';

export type TargetMarket = 'enterprise_fortune500' | 'mid_market_b2b' | 'smb_prosumer' | 'regulated_gov_defense';

export interface BusinessInputs {
  companyName: string;
  industry: IndustryType;
  budget: number; // in USD
  timelineMonths: number; // 3 to 60 months
  deploymentModel: DeploymentModel;
  riskProfile: RiskProfile;
  targetMarket: TargetMarket;
  expectedUserBase: number;
  useProprietaryModel: boolean;
  currency: 'USD' | 'EUR' | 'GBP';
}

export interface RoleAllocation {
  id: string;
  title: string;
  department: 'Leadership' | 'AI & Research' | 'Engineering' | 'Product & Design' | 'Sales & Marketing' | 'Legal & Compliance';
  baseSalary: number;
  count: number;
  hiringMonth: number;
  description: string;
  seniority: 'Principal' | 'Senior' | 'Mid' | 'Lead' | 'Executive';
}

export interface DepartmentSummary {
  name: string;
  headcount: number;
  annualCost: number;
  percentageOfBudget: number;
  roles: RoleAllocation[];
}

export interface Milestone {
  id: string;
  name: string;
  phase: string;
  startMonth: number;
  endMonth: number;
  status: 'Critical Path' | 'Standard' | 'Gate Check';
  deliverables: string[];
  budgetAllocated: number;
  kpis: string[];
}

export interface InfraSpecification {
  gpuType: string;
  gpuCount: number;
  trainingHoursTotal: number;
  monthlyInferenceHours: number;
  monthlyGpuCost: number;
  monthlyStorageCost: number;
  monthlyVectorDbCost: number;
  monthlyBandwidthCost: number;
  totalInfraCostTimeline: number;
  recommendedCloudProvider: string;
  tokenomicsEstimates: {
    monthlyInputTokensM: number;
    monthlyOutputTokensM: number;
    costPerMillionTokens: number;
  };
}

export interface FinancialMetricTimeline {
  month: number;
  capex: number;
  opex: number;
  totalSpend: number;
  cumulativeSpend: number;
  cashRemaining: number;
  projectedRevenue: number;
  activeEnterpriseClients: number;
  headcount: number;
}

export interface MonteCarloResult {
  percentile10: number[];
  percentile50: number[];
  percentile90: number[];
  probabilityOfProfitability: number;
  probabilityOfRunwayExhaustion: number;
  medianBreakevenMonth: number | null;
  medianRoi: number;
}

export interface BusinessCanvasSection {
  title: string;
  items: string[];
  description: string;
}

export interface ComplianceItem {
  id: string;
  standard: string;
  requirement: string;
  status: 'Mandatory' | 'Recommended' | 'Future Phase';
  estimatedCost: number;
  timelineWeeks: number;
  euAiActClassification: 'Minimal Risk' | 'High Risk' | 'General Purpose AI (Systemic)';
}

export interface BusinessPlanEvaluation {
  feasibilityScore: number; // 0 - 100
  aiReadinessScore: number; // 0 - 100
  capitalEfficiencyScore: number; // 0 - 100
  timeFeasibilityScore: number; // 0 - 100
  runwayMonths: number;
  burnRateMonthly: number;
  breakevenMonth: number | null;
  projectedArrEnd: number;
  grossMarginProjected: number;
  cacProjected: number;
  ltvProjected: number;
  ltvCacRatio: number;
  departments: DepartmentSummary[];
  milestones: Milestone[];
  infra: InfraSpecification;
  financialTimeline: FinancialMetricTimeline[];
  monteCarlo: MonteCarloResult;
  compliance: ComplianceItem[];
  canvas: Record<string, BusinessCanvasSection>;
  strategicRecommendations: string[];
  fatalRedFlags: string[];
}
