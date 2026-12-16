import { Fragment, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Database,
  AlertCircle,
  Wand2,
  BarChart3,
  Binary,
  ShieldCheck,
  Layers,
  Sparkles,
  History,
  Play,
  Loader2,
  Award,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { apiClient } from '../api/client';
import { useAppContext } from '../context/appContextDef';

const BENCHMARK_SUMMARY_CHART = [
  { defect: 'MissingValues (KNN)', Baseline: 96.23, Corrupted: 95.21, Remediated: 95.74 },
  { defect: 'Outliers (IQR)', Baseline: 96.23, Corrupted: 96.01, Remediated: 96.23 },
  { defect: 'ClassImbalance (ROS)', Baseline: 96.23, Corrupted: 96.28, Remediated: 96.56 },
];

export default function OverviewPage() {
  const navigate = useNavigate();
  const { setDatasetInfo } = useAppContext();
  const [isLaunchingDemo, setIsLaunchingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const launchDemo = async () => {
    setIsLaunchingDemo(true);
    setDemoError(null);
    try {
      const demoUrl = `${import.meta.env.BASE_URL}demo/breast_cancer.csv`;
      const res = await fetch(demoUrl);
      if (!res.ok) throw new Error('Unable to load demo CSV asset.');
      const blob = await res.blob();
      const file = new File([blob], 'breast_cancer.csv', { type: 'text/csv' });

      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await apiClient.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const newFileId = uploadRes.data.file_id;
      const profileRes = await apiClient.get(`/profile/${newFileId}?target_col=target`);
      setDatasetInfo(newFileId, 'breast_cancer.csv', profileRes.data);
      navigate('/dataset');
    } catch (err: any) {
      setDemoError(
        err?.response?.data?.detail ||
          err?.message ||
          'Backend API unreachable. Start local FastAPI or connect a hosted API URL in the sidebar.'
      );
    } finally {
      setIsLaunchingDemo(false);
    }
  };

  const workflowSteps = [
    { icon: Database, label: '1. Dataset Profiler', desc: 'Upload CSV, IQR Outliers & Class Ratio' },
    { icon: AlertCircle, label: '2. Controlled Defect', desc: 'Inject Missing / Outliers / Imbalance' },
    { icon: Wand2, label: '3. Remediation', desc: 'Apply 9 Targeted Fixes (Train Only)' },
    { icon: Binary, label: '4. ML Evaluation', desc: 'LR, Decision Tree, Random Forest' },
    { icon: BarChart3, label: '5. Stats & SHAP', desc: "McNemar's Test & Feature Drift" },
  ];

  const capabilities = [
    { label: 'DQ Corruptors', value: '3 Defects', sub: 'MissingValues, Outliers, ClassImbalance', icon: AlertCircle },
    { label: 'Remediation Suite', value: '9 Strategies', sub: 'Mean/Median/KNN · IQR/Z/IF · ROS/RUS/SMOTE', icon: Layers },
    { label: 'Evaluation Rigor', value: 'Leakage-Free', sub: 'Upfront 80/20 split before corruption', icon: ShieldCheck },
    { label: 'Statistical & XAI', value: 'McNemar + SHAP', sub: '405 benchmark runs · alpha = 0.05', icon: Sparkles },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-8">
      {/* Executive Hero Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white p-8 rounded-2xl shadow-lg border border-slate-700">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2.5 py-1 rounded-full">
            B.Tech Major Project · Dept. of CSE (Data Science)
          </span>
          <span className="inline-block text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 px-2.5 py-1 rounded-full">
            R.V.R &amp; J.C. College of Engineering
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
          Evaluating Data Quality Remediation for Machine Learning on Tabular Data
        </h1>
        <p className="text-slate-300 max-w-3xl leading-relaxed text-sm sm:text-base">
          Interactive research workbench quantifying how controlled missingness, extreme numerical outliers, and target class imbalance degrade supervised classifiers—and how nine targeted remediation algorithms restore accuracy, statistical parity, and SHAP clinical feature attributions without train-test data leakage.
        </p>

        {demoError && (
          <div className="mt-4 bg-rose-950/70 border border-rose-500/40 text-rose-200 px-4 py-2.5 rounded-lg text-xs">
            {demoError}
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={launchDemo}
            disabled={isLaunchingDemo}
            className="inline-flex items-center gap-2 bg-emerald-500 text-slate-950 px-5 py-2.5 rounded-lg font-semibold hover:bg-emerald-400 transition-colors shadow-sm text-sm disabled:opacity-60"
          >
            {isLaunchingDemo ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            {isLaunchingDemo ? 'Loading UCI Demo...' : 'Launch 1-Click Live Demo (UCI Breast Cancer)'}
          </button>

          <Link
            to="/dataset"
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-blue-500 transition-colors shadow-sm text-sm"
          >
            Upload Custom CSV <ArrowRight size={17} />
          </Link>

          <Link
            to="/compare"
            className="inline-flex items-center gap-2 bg-white/10 text-white border border-white/20 px-4 py-2.5 rounded-lg font-medium hover:bg-white/20 transition-colors text-sm"
          >
            Compare Runs
          </Link>

          <Link
            to="/history"
            className="inline-flex items-center gap-2 bg-transparent text-slate-300 hover:text-white px-3 py-2.5 rounded-lg font-medium transition-colors text-sm"
          >
            <History size={16} /> History
          </Link>
        </div>
      </div>

      {/* Capabilities Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {capabilities.map((cap) => {
          const Icon = cap.icon;
          return (
            <div key={cap.label} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-blue-300 transition-colors">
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

      {/* Pre-Verified Benchmark Showcase + Classifier Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Award size={18} className="text-blue-600" />
                Verified 405-Run Benchmark Highlight (UCI Breast Cancer · 30% Severity)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mean F1-Score (%) across 3 classifiers and 5 random seeds (42, 123, 456, 789, 2024)
              </p>
            </div>
            <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200">
              N = 569 · 30 features
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={BENCHMARK_SUMMARY_CHART} margin={{ top: 8, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="defect" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis domain={[93, 98]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => `${Number(v).toFixed(2)}%`}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Baseline" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Corrupted" fill="#DC2626" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Remediated" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 mb-1">Clean Baseline Models</h3>
            <p className="text-xs text-slate-500 mb-4">5-Seed Held-Out Test Evaluation (80/20 Split)</p>
            <div className="space-y-3">
              {[
                { name: 'Logistic Regression', f1: '98.48%', auc: '99.56%', acc: '98.07%', color: 'bg-blue-600' },
                { name: 'Random Forest', f1: '96.11%', auc: '99.26%', acc: '95.09%', color: 'bg-emerald-600' },
                { name: 'Decision Tree', f1: '94.10%', auc: '92.48%', acc: '92.63%', color: 'bg-amber-500' },
              ].map((m) => (
                <div key={m.name} className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-800">
                    <span className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${m.color}`} />
                      {m.name}
                    </span>
                    <span className="font-mono text-blue-700">{m.f1} F1</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 mt-1 font-mono">
                    <span>Acc: {m.acc}</span>
                    <span>AUC: {m.auc}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            SHAP (Random Forest, 30% MissingValues): <strong className="text-slate-700">worst concave points</strong> drops 0.0596 -&gt; 0.0477 and recovers to <strong className="text-emerald-700">0.0581</strong> with KNN.
          </div>
        </div>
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
    </div>
  );
}
