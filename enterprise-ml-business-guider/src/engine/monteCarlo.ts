import { MonteCarloResult } from '../types';

export function runMonteCarloSimulation(
  budget: number,
  timelineMonths: number,
  baseMonthlyBurn: number,
  baseMonthlyRevenueGrowth: number,
  acv: number,
  iterations: number = 1000
): MonteCarloResult {
  const simulationRuns: number[][] = [];
  let successfulRuns = 0;
  let runwayExhaustionRuns = 0;
  const breakevenMonths: number[] = [];
  const finalRois: number[] = [];

  // Box-Muller transform for standard normal random numbers
  function randomNormal(mean = 0, stdev = 1) {
    const u = 1 - Math.random();
    const v = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return z * stdev + mean;
  }

  for (let i = 0; i < iterations; i++) {
    let currentCash = budget;
    const runTrajectory: number[] = [];
    let hasBreakeven = false;
    let breakevenAt: number | null = null;
    let totalRevenueAccumulated = 0;

    // Simulate scenario-level shifts for this run
    const revenueFactor = Math.max(0.2, 1.0 + randomNormal(0, 0.28));
    const costFactor = Math.max(0.6, 1.0 + randomNormal(0, 0.15));
    const salesAdoptionDelay = Math.max(1, Math.round(randomNormal(timelineMonths * 0.25, 1.5)));

    for (let m = 1; m <= timelineMonths; m++) {
      // Monthly OpEx
      const monthOpEx = (baseMonthlyBurn * (1 + (m / timelineMonths) * 0.45)) * costFactor;
      
      // Monthly Revenue: ramp up after adoption delay
      let monthRevenue = 0;
      if (m >= salesAdoptionDelay) {
        const activeMonths = m - salesAdoptionDelay;
        const projectedSalesVelocity = Math.pow(activeMonths, 1.45) * (baseMonthlyRevenueGrowth * 0.35);
        monthRevenue = Math.max(0, projectedSalesVelocity * revenueFactor * (1 + randomNormal(0, 0.18)));
      }

      totalRevenueAccumulated += monthRevenue;
      const netMonthlyCashFlow = monthRevenue - monthOpEx;
      currentCash += netMonthlyCashFlow;

      if (netMonthlyCashFlow > 0 && !hasBreakeven) {
        hasBreakeven = true;
        breakevenAt = m;
      }

      if (currentCash <= 0) {
        currentCash = 0;
      }

      runTrajectory.push(Math.round(currentCash));
    }

    if (currentCash > 0) {
      successfulRuns++;
    } else {
      runwayExhaustionRuns++;
    }

    if (breakevenAt !== null) {
      breakevenMonths.push(breakevenAt);
    }

    const roi = ((totalRevenueAccumulated + currentCash - budget) / budget) * 100;
    finalRois.push(roi);

    simulationRuns.push(runTrajectory);
  }

  // Calculate percentiles month by month
  const p10: number[] = [];
  const p50: number[] = [];
  const p90: number[] = [];

  for (let m = 0; m < timelineMonths; m++) {
    const monthValues = simulationRuns.map(run => run[m]).sort((a, b) => a - b);
    const idx10 = Math.floor(iterations * 0.10);
    const idx50 = Math.floor(iterations * 0.50);
    const idx90 = Math.floor(iterations * 0.90);

    p10.push(monthValues[idx10]);
    p50.push(monthValues[idx50]);
    p90.push(monthValues[idx90]);
  }

  breakevenMonths.sort((a, b) => a - b);
  const medianBreakeven = breakevenMonths.length > 0 
    ? breakevenMonths[Math.floor(breakevenMonths.length / 2)] 
    : null;

  finalRois.sort((a, b) => a - b);
  const medianRoi = finalRois[Math.floor(iterations / 2)] || 0;

  return {
    percentile10: p10,
    percentile50: p50,
    percentile90: p90,
    probabilityOfProfitability: Math.round(((iterations - runwayExhaustionRuns) / iterations) * 100),
    probabilityOfRunwayExhaustion: Math.round((runwayExhaustionRuns / iterations) * 100),
    medianBreakevenMonth: medianBreakeven,
    medianRoi: Math.round(medianRoi)
  };
}
