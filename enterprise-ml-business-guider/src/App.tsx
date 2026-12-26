import React, { useState } from 'react';
import { ZentraDashboard } from './components/ZentraDashboard';
import { SchemaWizardModal } from './components/SchemaWizardModal';
import { 
  BusinessInputSchema, 
  PipelineExecutionTrace, 
  executeMLToLLMPipeline 
} from './engine/pipelineEngine';
import { BUSINESS_IDEAS_DATASET } from './data/businessIdeasDataset';

export function App() {
  // Default to the first curated business idea in our dataset (under $50k)
  const defaultIdea = BUSINESS_IDEAS_DATASET[0];

  const [currentSchema, setCurrentSchema] = useState<BusinessInputSchema>({
    ideaTitle: defaultIdea.title,
    domainStream: defaultIdea.domain,
    mainAims: defaultIdea.mainAims,
    budget: defaultIdea.budgetCap,
    currency: 'USD',
    timelineMonths: defaultIdea.suggestedDeadlineMonths,
    targetAudience: defaultIdea.targetAudience,
    monetizationStream: defaultIdea.monetizationStream
  });

  // Execute initial pipeline trace
  const [pipelineTrace, setPipelineTrace] = useState<PipelineExecutionTrace>(() => {
    return executeMLToLLMPipeline({
      ideaTitle: defaultIdea.title,
      domainStream: defaultIdea.domain,
      mainAims: defaultIdea.mainAims,
      budget: defaultIdea.budgetCap,
      currency: 'USD',
      timelineMonths: defaultIdea.suggestedDeadlineMonths,
      targetAudience: defaultIdea.targetAudience,
      monetizationStream: defaultIdea.monetizationStream
    });
  });

  const [isWizardOpen, setIsWizardOpen] = useState(false);

  const handleCompletePipeline = (newTrace: PipelineExecutionTrace) => {
    setPipelineTrace(newTrace);
    setCurrentSchema(newTrace.inputSchema);
  };

  return (
    <div className="min-h-screen bg-[#ECEFF3]">
      {/* Main Zentra Enterprise Dashboard matching reference image */}
      <ZentraDashboard
        trace={pipelineTrace}
        onOpenSchemaWizard={() => setIsWizardOpen(true)}
      />

      {/* Step-by-Step Schema Wizard Modal */}
      <SchemaWizardModal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onCompletePipeline={handleCompletePipeline}
        currentSchema={currentSchema}
      />
    </div>
  );
}

export default App;
