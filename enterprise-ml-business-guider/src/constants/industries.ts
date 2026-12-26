import { IndustryType, DeploymentModel, TargetMarket } from '../types';

export interface IndustryBenchmark {
  id: IndustryType;
  name: string;
  category: string;
  description: string;
  typicalAcv: number; // Average Contract Value in USD
  grossMarginPct: number;
  computeIntensity: 'Low' | 'Medium' | 'High' | 'Extremely High';
  defaultModelArchitecture: string;
  dataComplexity: 'Structured' | 'Multimodal' | 'High-Dimensional Sensor' | 'Unstructured Text & Tables';
  regulatoryLevel: 'Extreme' | 'High' | 'Moderate' | 'Standard';
  primaryCompliance: string[];
  suggestedRoles: string[];
  keyRisks: string[];
  valueProposition: string;
}

export const INDUSTRY_BENCHMARKS: Record<IndustryType, IndustryBenchmark> = {
  enterprise_rag: {
    id: 'enterprise_rag',
    name: 'Enterprise Knowledge RAG & Agentic Ops',
    category: 'Enterprise SaaS & MLOps',
    description: 'Autonomous multi-agent document intelligence, enterprise search, neural semantic synthesis, and context-aware tool use across private enterprise silos.',
    typicalAcv: 75000,
    grossMarginPct: 78,
    computeIntensity: 'Medium',
    defaultModelArchitecture: 'Hybrid Vector + Sparse BM25, ColBERT reranker, Fine-tuned Llama-3-70B / Mistral-Large',
    dataComplexity: 'Unstructured Text & Tables',
    regulatoryLevel: 'Moderate',
    primaryCompliance: ['SOC2 Type II', 'ISO 27001', 'GDPR Article 28', 'EU AI Act Tier 1'],
    suggestedRoles: ['Head of AI Systems', 'Senior Vector Infra Engineer', 'LLM Alignment Specialist', 'Enterprise Solutions Architect'],
    keyRisks: ['Hallucination in critical workflows', 'Data lineage leakage across tenant boundaries', 'GPU token price volatility'],
    valueProposition: 'Cuts manual knowledge work by 65% with sub-second verified semantic retrieval across millions of enterprise docs.'
  },
  healthcare_ai: {
    id: 'healthcare_ai',
    name: 'Clinical Diagnostics & BioTech Discovery',
    category: 'Healthcare & Life Sciences',
    description: 'FDA-cleared computer vision pathology analysis, clinical notes summarization, biomarker discovery, and real-time patient risk triage.',
    typicalAcv: 180000,
    grossMarginPct: 82,
    computeIntensity: 'Extremely High',
    defaultModelArchitecture: '3D ResNet, Multimodal Transformer (Vision + EHR), Contrastive Pre-trained BioBERT',
    dataComplexity: 'Multimodal',
    regulatoryLevel: 'Extreme',
    primaryCompliance: ['HIPAA / HITECH', 'FDA 510(k) Pre-Market', 'EU AI Act High-Risk Annex III', 'ISO 13485'],
    suggestedRoles: ['Chief Medical Officer / VP Clinical', 'Principal Bio-ML Scientist', 'Regulatory Affairs Director', 'Biomedical Data Engineer'],
    keyRisks: ['Lengthy 18-month FDA validation cycles', 'False negative clinical liabilities', 'Strict data de-identification constraints'],
    valueProposition: 'Accelerates diagnostic screening accuracy by 40% while slashing clinical review overhead by 4.2 hours per physician daily.'
  },
  fintech_risk: {
    id: 'fintech_risk',
    name: 'FinTech Fraud & Algorithmic Risk Intelligence',
    category: 'Financial Services',
    description: 'Sub-10ms graph neural network fraud interception, AML anomaly detection, real-time credit underwriting, and portfolio stress modeling.',
    typicalAcv: 125000,
    grossMarginPct: 84,
    computeIntensity: 'High',
    defaultModelArchitecture: 'Temporal Graph Neural Networks (TGNN), XGBoost ensembles, Deep Autoencoders',
    dataComplexity: 'Structured',
    regulatoryLevel: 'Extreme',
    primaryCompliance: ['PCI-DSS Level 1', 'SEC / FINRA Model Governance', 'OCC 2011-12 SR', 'EU AI Act High Risk'],
    suggestedRoles: ['VP Quantitative Risk', 'GNN Research Engineer', 'Low-Latency C++ / Rust ML Engineer', 'Compliance & Ethics Lead'],
    keyRisks: ['Adversarial fraud evasion patterns', 'Algorithmic bias in credit scoring', 'Sub-millisecond inference SLA breach penalties'],
    valueProposition: 'Suppresses false positives by 72% while detecting synthetic identity and transaction fraud in under 8 milliseconds.'
  },
  computer_vision: {
    id: 'computer_vision',
    name: 'Industrial Vision Inspection & Quality Assurance',
    category: 'Manufacturing & Industrial AI',
    description: 'Edge-accelerated micro-defect detection, semiconductor wafer inspection, high-speed assembly line QA, and automated safety compliance.',
    typicalAcv: 95000,
    grossMarginPct: 74,
    computeIntensity: 'High',
    defaultModelArchitecture: 'YOLOv10 + Segment Anything Model (SAM) fine-tuned, TensorRT Edge Quantization (INT8)',
    dataComplexity: 'Multimodal',
    regulatoryLevel: 'Moderate',
    primaryCompliance: ['ISO 9001', 'CE Marking', 'OSHA Safety Standards', 'EU Machinery Directive'],
    suggestedRoles: ['Lead Computer Vision Engineer', 'Embedded Hardware / Edge AI Engineer', 'Field Deployment Architect', 'Industrial UX Designer'],
    keyRisks: ['On-site optical calibration drift', 'Harsh factory floor hardware failures', 'Edge firmware OTA update failures'],
    valueProposition: 'Guarantees 99.98% defect capture on 1,200 parts/min assembly lines, reducing factory scrap costs by $1.8M annually.'
  },
  cybersecurity_ai: {
    id: 'cybersecurity_ai',
    name: 'Autonomous SOC & AI Threat Hunting',
    category: 'Cybersecurity',
    description: 'Autonomous incident response, zero-day payload detection, eBPF behavioral telemetry analysis, and automated threat actor attribution.',
    typicalAcv: 140000,
    grossMarginPct: 86,
    computeIntensity: 'High',
    defaultModelArchitecture: 'Sequence Transformers, Deep Packet Inspection Autoencoders, Reinforcement Learning for Defense',
    dataComplexity: 'High-Dimensional Sensor',
    regulatoryLevel: 'High',
    primaryCompliance: ['SOC2 Type II', 'FedRAMP High', 'CMMC 2.0', 'NIST 800-53'],
    suggestedRoles: ['Head of Threat Research', 'Senior SOC ML Engineer', 'Kernel / eBPF Systems Engineer', 'Enterprise CISO Liaison'],
    keyRisks: ['Sophisticated adversarial prompt injection', 'Model evasion via stealth sleep payloads', 'False isolation of critical prod servers'],
    valueProposition: 'Compresses Mean Time to Detect (MTTD) from 19 days to 4 minutes with fully autonomous containment playbooks.'
  },
  autonomous_robotics: {
    id: 'autonomous_robotics',
    name: 'Autonomous Mobile Robotics & Fleet Intelligence',
    category: 'Robotics & Logistics',
    description: 'Perception-action foundation models, spatial VLA (Vision-Language-Action), warehouse swarm navigation, and robotic manipulation.',
    typicalAcv: 210000,
    grossMarginPct: 68,
    computeIntensity: 'Extremely High',
    defaultModelArchitecture: 'Diffusion Policy, Vision-Language-Action (VLA) Transformers, Isaac Sim Reinforcement Learning',
    dataComplexity: 'High-Dimensional Sensor',
    regulatoryLevel: 'High',
    primaryCompliance: ['ISO 3691-4', 'ANSI/RIA R15.08', 'CE Machinery Directive', 'IEC 61508 SIL 2'],
    suggestedRoles: ['VP Robotics Systems', 'VLA Foundation Model Researcher', 'Perception SLAM Engineer', 'Fleet Operations Manager'],
    keyRisks: ['Physical collision liability', 'Sim-to-real transfer domain gaps', 'High CapEx for physical robot prototyping rigs'],
    valueProposition: 'Unlocks 24/7 continuous autonomous material handling with 99.999% human-safe navigation in dynamic distribution hubs.'
  },
  legal_contract_ai: {
    id: 'legal_contract_ai',
    name: 'Legal Intelligence & Automated Contract Redlining',
    category: 'LegalTech & RegTech',
    description: 'Autonomous contract negotiation, regulatory delta tracking, cross-jurisdiction liability auditing, and M&A due diligence extraction.',
    typicalAcv: 65000,
    grossMarginPct: 85,
    computeIntensity: 'Low',
    defaultModelArchitecture: 'Fine-tuned Dense Retrieval + Legal-Domain LLM, Strict Constrained Decoding (Grammar-guided)',
    dataComplexity: 'Unstructured Text & Tables',
    regulatoryLevel: 'High',
    primaryCompliance: ['ABA Rule 1.6 Confidentiality', 'SOC2 Type II', 'EU AI Act Transparency Tier', 'State Bar Ethics Guidelines'],
    suggestedRoles: ['Head of Legal Knowledge Engineering', 'Prompt Alignment & Eval Lead', 'Fullstack Enterprise SaaS Engineer', 'Enterprise Legal Sales Exec'],
    keyRisks: ['Fabricated legal citations', 'Breach of client attorney-client privilege', 'Unapproved contract clause sign-offs'],
    valueProposition: 'Reduces contract negotiation turnaround from 9 days to 30 minutes with guaranteed zero unauthorized risk deviations.'
  },
  ecommerce_recsys: {
    id: 'ecommerce_recsys',
    name: 'Hyper-Personalized Recommendation & Dynamic Pricing',
    category: 'Retail & Consumer AI',
    description: 'Real-time multi-objective ranking, visual similarity search, dynamic price elasticity modeling, and autonomous marketing generative creative.',
    typicalAcv: 55000,
    grossMarginPct: 88,
    computeIntensity: 'Medium',
    defaultModelArchitecture: 'Two-Tower Deep Retrieval + DLRM (Deep Learning Recommendation Model), Transformer-based Session Reranker',
    dataComplexity: 'Structured',
    regulatoryLevel: 'Moderate',
    primaryCompliance: ['GDPR Consumer Profiling Article 22', 'CCPA / CPRA', 'FTC Dynamic Pricing Guidelines'],
    suggestedRoles: ['Staff RecSys Engineer', 'Real-Time Streaming Data Engineer', 'Growth Experimentation Lead', 'Product Manager - Monetization'],
    keyRisks: ['Cold start latency degradation', 'Filter bubbles and inventory cannibalization', 'Algorithmic collusion accusations'],
    valueProposition: 'Drives +18.4% average order value (AOV) and +31% conversion rates through sub-15ms contextual real-time ranking.'
  }
};

export const DEPLOYMENT_BENCHMARKS: Record<DeploymentModel, {
  name: string;
  marginAdjustment: number;
  capexMultiplier: number;
  infraMultiplier: number;
  salesCycleMonths: number;
  enterpriseTrustRating: string;
  notes: string;
}> = {
  saas_cloud: {
    name: 'Multi-Tenant Cloud SaaS (AWS/GCP/Azure)',
    marginAdjustment: 0,
    capexMultiplier: 0.8,
    infraMultiplier: 1.0,
    salesCycleMonths: 3,
    enterpriseTrustRating: 'Tier 3 (Standard B2B)',
    notes: 'Fastest time-to-market, low CapEx, standard SOC2 required.'
  },
  private_vpc: {
    name: 'Dedicated Private VPC / Customer Enclave',
    marginAdjustment: -5,
    capexMultiplier: 1.2,
    infraMultiplier: 1.4,
    salesCycleMonths: 5,
    enterpriseTrustRating: 'Tier 2 (High Trust Enterprise)',
    notes: 'Preferred by mid-to-large enterprises; client data never leaves designated virtual boundary.'
  },
  on_premise: {
    name: 'Air-Gapped On-Premises / Sovereign Server',
    marginAdjustment: -12,
    capexMultiplier: 1.9,
    infraMultiplier: 0.7,
    salesCycleMonths: 9,
    enterpriseTrustRating: 'Tier 1 (Gov / Defense / Tier 1 Bank)',
    notes: 'Highest contract values ($250k+ ACV); long procurement and hardware qualification cycles.'
  },
  edge_hybrid: {
    name: 'Edge AI + Central Hybrid Orchestration',
    marginAdjustment: -4,
    capexMultiplier: 1.5,
    infraMultiplier: 1.1,
    salesCycleMonths: 6,
    enterpriseTrustRating: 'Tier 2 (Industrial & IoT)',
    notes: 'Local inference on edge devices (Jetson, TensorRT) with cloud fleet telemetry and federated fine-tuning.'
  }
};

export const TARGET_MARKET_BENCHMARKS: Record<TargetMarket, {
  name: string;
  acvMultiplier: number;
  salesCycleLength: number;
  churnRateAnnual: number;
  cacEstimate: number;
}> = {
  enterprise_fortune500: {
    name: 'Global Fortune 500 Enterprises',
    acvMultiplier: 2.8,
    salesCycleLength: 8,
    churnRateAnnual: 4.5,
    cacEstimate: 42000
  },
  mid_market_b2b: {
    name: 'Mid-Market B2B ($50M-$500M Revenue)',
    acvMultiplier: 1.0,
    salesCycleLength: 4,
    churnRateAnnual: 9.0,
    cacEstimate: 16500
  },
  smb_prosumer: {
    name: 'SMBs & High-Volume Prosumers',
    acvMultiplier: 0.25,
    salesCycleLength: 1.5,
    churnRateAnnual: 18.0,
    cacEstimate: 3200
  },
  regulated_gov_defense: {
    name: 'Regulated Government, Defense & Healthcare',
    acvMultiplier: 3.5,
    salesCycleLength: 12,
    churnRateAnnual: 2.0,
    cacEstimate: 75000
  }
};
