import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database, AlertCircle, Wand2, BarChart3, Binary, ShieldCheck, Layers, Sparkles, History } from 'lucide-react';

export default function OverviewPage() {
  const workflowSteps = [
    { icon: Database, label: 'Dataset', desc: 'Upload CSV & Profile' },
    { icon: AlertCircle, label: 'Quality Issue', desc: 'Inject Missing / Outliers / Imbalance' },
    { icon: Wand2, label: 'Remediation', desc: 'Apply 9 Targeted Fixes' },
    { icon: Binary, label: 'ML Eval', desc: 'Train LR, DT, RF (80/20)' },
    { icon: BarChart3, label: 'Analysis', desc: "McNemar's Test & SHAP" },
  ];

  const capabilities = [
    { label: 'DQ Corruptors', value: '3 Defects', sub: 'MissingValues, Outliers, ClassImbalance', icon: AlertCircle },
    { label: 'Remediation Suite', value: '9 Strategies', sub: 'Mean/Median/KNN · IQR/Z/IF · ROS/RUS/SMOTE', icon: Layers },
    { label: 'Evaluation Rigor', value: 'Leakage-Free', sub: 'Upfront stratified split before corruption', icon: ShieldCheck },
    { label: 'Explainability', value: 'McNemar + SHAP', sub: 'Paired p-values & feature-importance drift', icon: Sparkles },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white p-8 rounded-2xl shadow-md border border-slate-700">
        <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2.5 py-1 rounded-full mb-4">
          Systematic Tabular ML Research Platform
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
          Evaluating Data Quality Remediation for Machine Learning on Tabular Data
        </h1>
        <p className="text-slate-300 max-w-3xl leading-relaxed text-sm sm:text-base">
          Measure how controlled missing values, numerical outliers, and target class imbalance degrade downstream classifiers, and benchmark nine algorithmic remediation strategies side-by-side with paired McNemar testing and SHAP explainability.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/dataset"
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-blue-500 transition-colors shadow-sm text-sm"
          >
            Start New Experiment <ArrowRight size={17} />
          </Link>
          <Link
            to="/compare"
            className="inline-flex items-center gap-2 bg-white/10 text-white border border-white/20 px-5 py-2.5 rounded-lg font-medium hover:bg-white/20 transition-colors text-sm"
          >
            Compare Historical Runs
          </Link>
          <Link
            to="/history"
            className="inline-flex items-center gap-2 bg-transparent text-slate-300 hover:text-white px-4 py-2.5 rounded-lg font-medium transition-colors text-sm"
          >
            <History size={16} /> View History
          </Link>
        </div>
      </div>

      {/* Capabilities Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {capabilities.map((cap) => {
          const Icon = cap.icon;
          return (
            <div key={cap.label} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{cap.label}</span>
                <Icon size={16} className="text-blue-600" />
              </div>
              <div className="text-xl font-bold text-slate-900">{cap.value}</div>
              <div className="text-xs text-slate-500 mt-1">{cap.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Research Workflow */}
      <div>
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Grouped Research Workflow</h2>
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {workflowSteps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <Fragment key={idx}>
                <div className="flex-1 w-full bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center text-center hover:border-blue-300 hover:shadow-md transition-all">
                  <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-3 border border-blue-100">
                    <Icon size={21} />
                  </div>
                  <h3 className="font-semibold text-slate-900 text-sm mb-1">{step.label}</h3>
                  <p className="text-xs text-slate-500">{step.desc}</p>
                </div>
                {idx < workflowSteps.length - 1 && (
                  <div className="hidden md:block text-slate-300 shrink-0">
                    <ArrowRight size={20} />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-2">Leakage-Free Controlled Corruption</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            The platform partitions uploaded datasets once upfront (80/20 stratified split) and injects seeded defects strictly into the training split. Holding out an identical clean test set guarantees fair comparison and valid paired McNemar statistics across all conditions.
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-2">Algorithmic Remediation &amp; SHAP</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Apply Mean, Median, or KNN imputation, IQR/Z-score clipping or Isolation Forest filtering, and Random Oversampling, Undersampling, or SMOTE/SMOTENC, then track both predictive Recovery Scores and SHAP feature-importance drift.
          </p>
        </div>
      </div>
    </div>
  );
}
