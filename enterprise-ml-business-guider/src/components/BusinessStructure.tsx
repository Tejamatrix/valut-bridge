import React, { useState } from 'react';
import { 
  Users, 
  Briefcase, 
  DollarSign, 
  Calendar, 
  ChevronRight, 
  Award, 
  Building, 
  CheckCircle,
  Network
} from 'lucide-react';
import { DepartmentSummary, RoleAllocation, BusinessInputs } from '../types';

interface BusinessStructureProps {
  departments: DepartmentSummary[];
  inputs: BusinessInputs;
}

export const BusinessStructure: React.FC<BusinessStructureProps> = ({ departments, inputs }) => {
  const [selectedDept, setSelectedDept] = useState<string>(departments[0]?.name || 'AI & Research');
  const currencySymbol = inputs.currency === 'USD' ? '$' : inputs.currency === 'EUR' ? '€' : '£';

  const totalHeadcount = departments.reduce((acc, d) => acc + d.headcount, 0);
  const totalPayroll = departments.reduce((acc, d) => acc + d.annualCost, 0);

  const activeDeptData = departments.find(d => d.name === selectedDept) || departments[0];

  const getSeniorityBadge = (seniority: RoleAllocation['seniority']) => {
    switch (seniority) {
      case 'Executive': return 'bg-purple-950/80 text-purple-300 border-purple-800';
      case 'Principal': return 'bg-cyan-950/80 text-cyan-300 border-cyan-800';
      case 'Lead': return 'bg-indigo-950/80 text-indigo-300 border-indigo-800';
      case 'Senior': return 'bg-emerald-950/80 text-emerald-300 border-emerald-800';
      default: return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-4 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <Users className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">Optimal Headcount</span>
            <div className="text-2xl font-black font-mono text-white">
              {totalHeadcount} <span className="text-xs font-normal text-slate-400">Team Members</span>
            </div>
          </div>
        </div>

        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-4 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <DollarSign className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">Annualized Talent CapEx/OpEx</span>
            <div className="text-2xl font-black font-mono text-emerald-400">
              {currencySymbol}{(totalPayroll / 1000000).toFixed(2)}M
            </div>
          </div>
        </div>

        <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-4 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
            <Network className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium">Active Functional Units</span>
            <div className="text-2xl font-black font-mono text-cyan-400">
              {departments.length} <span className="text-xs font-normal text-slate-400">Departments</span>
            </div>
          </div>
        </div>

      </div>

      {/* Interactive Organogram Structure */}
      <div className="bg-[#0f172a]/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4 mb-6 gap-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Network className="w-4 h-4 text-indigo-400" />
              Dynamic Enterprise ML Organogram & Talent Architecture
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Role distribution calibrated to ${ (inputs.budget / 1000000).toFixed(1) }M budget and { inputs.timelineMonths }-month milestone roadmap
            </p>
          </div>
          <span className="text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
            Standard US/EU Tier-1 Market Base + 20% Tax/Benefits Overhead
          </span>
        </div>

        {/* Department Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-6">
          {departments.map((dept) => (
            <button
              key={dept.name}
              onClick={() => setSelectedDept(dept.name)}
              className={`p-3 rounded-xl border text-left transition flex flex-col justify-between ${
                selectedDept === dept.name
                  ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md shadow-indigo-500/10'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <div className="text-xs font-semibold truncate">{dept.name}</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-base font-bold font-mono text-slate-100">{dept.headcount}</span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {currencySymbol}{(dept.annualCost / 1000).toFixed(0)}k/yr
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Roles in selected department */}
        {activeDeptData && (
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-5">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="text-sm font-bold text-slate-200">{activeDeptData.name} Roster</span>
                <span className="text-xs font-mono text-indigo-400 bg-indigo-950/50 border border-indigo-800/50 px-2 py-0.5 rounded">
                  {activeDeptData.headcount} Personnel
                </span>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Annual Payroll: <strong className="text-emerald-400">{currencySymbol}{activeDeptData.annualCost.toLocaleString()}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeDeptData.roles.map((role) => (
                <div 
                  key={role.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 hover:border-slate-700 transition"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
                        {role.title}
                        {role.count > 1 && (
                          <span className="text-xs font-bold text-cyan-400 bg-cyan-950/80 border border-cyan-800 px-1.5 py-0.2 rounded-full">
                            x{role.count}
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {role.description}
                      </p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase font-mono ${getSeniorityBadge(role.seniority)}`}>
                      {role.seniority}
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                      Hire: Month {role.hiringMonth}
                    </span>
                    <span className="text-emerald-400 font-bold">
                      {currencySymbol}{role.baseSalary.toLocaleString()} base / yr
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
