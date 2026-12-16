import { useState, useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, CheckCircle2, AlertCircle, ArrowRight, Loader2, Sparkles, Search, Database } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useAppContext } from '../context/appContextDef';
import { apiClient } from '../api/client';

export default function DatasetPage() {
  const { fileId, fileName, profile, setDatasetInfo, clearDatasetInfo } = useAppContext();
  const navigate = useNavigate();

  const [isUploading, setIsUploading] = useState(false);
  const [isProfiling, setIsProfiling] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState('');
  const [columnSearch, setColumnSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const uploadAndProfileFile = useCallback(
    async (file: File, defaultTarget?: string) => {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        setError('Please upload a valid CSV file.');
        return;
      }

      setIsUploading(true);
      setError(null);
      setSelectedTarget(defaultTarget || '');
      clearDatasetInfo();

      const formData = new FormData();
      formData.append('file', file);

      try {
        const uploadRes = await apiClient.post('/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const newFileId = uploadRes.data.file_id;
        const newFileName = uploadRes.data.filename;

        setIsUploading(false);
        setIsProfiling(true);

        const profileUrl = defaultTarget
          ? `/profile/${newFileId}?target_col=${encodeURIComponent(defaultTarget)}`
          : `/profile/${newFileId}`;
        const profileRes = await apiClient.get(profileUrl);

        setDatasetInfo(newFileId, newFileName, profileRes.data);
      } catch (err: any) {
        console.error(err);
        setError(err.response?.data?.detail || err.message || 'An error occurred during upload or profiling.');
      } finally {
        setIsUploading(false);
        setIsProfiling(false);
      }
    },
    [setDatasetInfo, clearDatasetInfo]
  );

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;
      await uploadAndProfileFile(file);
    },
    [uploadAndProfileFile]
  );

  const loadDemoCsv = async (demoName: string, defaultTarget: string) => {
    setError(null);
    setIsUploading(true);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}demo/${demoName}`);
      if (!res.ok) throw new Error(`Failed to fetch ${demoName}`);
      const blob = await res.blob();
      const file = new File([blob], demoName, { type: 'text/csv' });
      await uploadAndProfileFile(file, defaultTarget);
    } catch (err: any) {
      setIsUploading(false);
      setError(err?.message || 'Unable to load sample demo dataset.');
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'text/csv': ['.csv'] },
    maxFiles: 1,
  });

  const filteredNumerical = useMemo(() => {
    if (!profile) return [];
    const q = columnSearch.trim().toLowerCase();
    return q
      ? profile.columns.numerical.filter((c) => c.toLowerCase().includes(q))
      : profile.columns.numerical;
  }, [profile, columnSearch]);

  const filteredCategorical = useMemo(() => {
    if (!profile) return [];
    const q = columnSearch.trim().toLowerCase();
    return q
      ? profile.columns.categorical.filter((c) => c.toLowerCase().includes(q))
      : profile.columns.categorical;
  }, [profile, columnSearch]);

  const outlierChartData = useMemo(() => {
    if (!profile?.outliers_iqr) return [];
    return Object.entries(profile.outliers_iqr)
      .map(([col, info]) => ({
        feature: col.length > 16 ? `${col.slice(0, 14)}..` : col,
        fullName: col,
        outliers: info.outliers_count,
        pct: Number(info.outliers_percentage.toFixed(1)),
      }))
      .filter((d) => d.outliers > 0)
      .sort((a, b) => b.outliers - a.outliers)
      .slice(0, 8);
  }, [profile]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Dataset Configuration &amp; Profiling</h2>
          <p className="text-sm text-slate-500 mt-1">
            Upload any tabular CSV or launch a built-in benchmark dataset
          </p>
        </div>
        {profile && (
          <button
            onClick={() => navigate('/experiment')}
            className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
          >
            Configure Experiment <ArrowRight size={16} />
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-start gap-3">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Upload + Quick Demo Strip */}
      {!profile && !isProfiling && (
        <div className="space-y-4">
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200 ${
              isDragActive
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/70 shadow-sm'
            }`}
          >
            <input {...getInputProps()} />
            <div className="flex justify-center mb-4">
              {isUploading ? (
                <Loader2 size={48} className="text-blue-600 animate-spin" />
              ) : (
                <UploadCloud size={48} className={isDragActive ? 'text-blue-500' : 'text-slate-400'} />
              )}
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-1">
              {isUploading ? 'Uploading Dataset...' : 'Drag & drop your tabular CSV here'}
            </h3>
            <p className="text-sm text-slate-500">
              {isUploading ? 'Please wait while we upload and profile the schema.' : 'or click to browse from your computer (.csv)'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                <Sparkles size={18} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Quick-Load Presentation Datasets</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  One click uploads and profiles the benchmark CSV directly for live review demonstrations.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={isUploading || isProfiling}
                onClick={() => loadDemoCsv('breast_cancer.csv', 'target')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <Database size={14} /> UCI Breast Cancer (569×31)
              </button>
              <button
                type="button"
                disabled={isUploading || isProfiling}
                onClick={() => loadDemoCsv('sample.csv', 'target')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Sample Mixed CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profiling State */}
      {isProfiling && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <div className="flex justify-center mb-4">
            <Loader2 size={40} className="text-blue-600 animate-spin" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900">Profiling Dataset...</h3>
          <p className="text-sm text-slate-500 mt-2">
            Analyzing numerical/categorical schema, missingness, IQR outliers, and class balance.
          </p>
        </div>
      )}

      {/* Profile Results */}
      {profile && !isProfiling && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-100 text-emerald-700 p-2 rounded-full">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900">{fileName}</h4>
                <p className="text-xs text-slate-600">Validated &amp; profiled via DatasetProfiler</p>
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedTarget('');
                setColumnSearch('');
                clearDatasetInfo();
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Switch Dataset
            </button>
          </div>

          {fileId && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-800">Inspect Target Class Balance</h4>
                <p className="text-xs text-slate-500">
                  Select the target column to compute class proportions prior to corruption.
                </p>
              </div>
              <select
                value={selectedTarget}
                onChange={async (e) => {
                  const col = e.target.value;
                  setSelectedTarget(col);
                  setError(null);
                  try {
                    const url = col
                      ? `/profile/${fileId}?target_col=${encodeURIComponent(col)}`
                      : `/profile/${fileId}`;
                    const profileRes = await apiClient.get(url);
                    setDatasetInfo(fileId, fileName || 'dataset.csv', profileRes.data);
                  } catch (err: any) {
                    setError(err.response?.data?.detail || err.message || 'Failed to inspect target column.');
                  }
                }}
                className="sm:w-64 p-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="">-- Select Target Column --</option>
                {[...profile.columns.numerical, ...profile.columns.categorical].map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Total Rows</span>
              <span className="text-2xl font-bold text-slate-900">{profile.shape.rows.toLocaleString()}</span>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Total Columns</span>
              <span className="text-2xl font-bold text-slate-900">{profile.shape.columns}</span>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Missing Cells</span>
              <span className="text-2xl font-bold text-slate-900">{profile.missing_values.total_missing.toLocaleString()}</span>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">Duplicate Rows</span>
              <span className="text-2xl font-bold text-slate-900">{profile.duplicates.toLocaleString()}</span>
            </div>
          </div>

          {/* Visual Class Balance & Outlier Chart */}
          {(profile.target_distribution || outlierChartData.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {profile.target_distribution && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                  <h3 className="font-semibold text-slate-800 text-sm mb-4">Target Class Balance</h3>
                  <div className="space-y-3">
                    {Object.entries(profile.target_distribution).map(([cls, ratio], i) => {
                      const pct = (ratio as number) * 100;
                      return (
                        <div key={cls}>
                          <div className="flex justify-between text-xs font-medium mb-1">
                            <span className="text-slate-700 font-mono">Class {cls}</span>
                            <span className="text-slate-900 font-semibold">{pct.toFixed(2)}%</span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${i % 2 === 0 ? 'bg-blue-600' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {outlierChartData.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                  <h3 className="font-semibold text-slate-800 text-sm mb-3">Top Features by IQR Outliers</h3>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={outlierChartData} margin={{ top: 5, right: 10, left: -16, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="feature" tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          formatter={(val, _name, props) => [`${val} rows (${props?.payload?.pct}%)`, props?.payload?.fullName]}
                          contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                        />
                        <Bar dataKey="outliers" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Column Search Filter */}
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-800">Feature Schema Breakdown</h3>
            <div className="relative w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                placeholder="Filter columns..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
                <h3 className="font-semibold text-slate-800 text-sm">
                  Numerical Columns ({filteredNumerical.length})
                </h3>
              </div>
              <div className="p-0 max-h-64 overflow-y-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 bg-slate-50 uppercase sticky top-0">
                    <tr>
                      <th className="px-5 py-3 font-medium">Column</th>
                      <th className="px-5 py-3 font-medium text-right">Missing %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredNumerical.length > 0 ? (
                      filteredNumerical.map((col) => (
                        <tr key={col} className="hover:bg-slate-50">
                          <td className="px-5 py-2.5 font-medium text-slate-700">{col}</td>
                          <td className="px-5 py-2.5 text-slate-600 font-mono text-xs text-right">
                            {profile.missing_values.percentages[col]?.toFixed(1) || '0.0'}%
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={2} className="px-5 py-4 text-center text-slate-500">
                          No matching numerical columns
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
                <h3 className="font-semibold text-slate-800 text-sm">
                  Categorical Columns ({filteredCategorical.length})
                </h3>
              </div>
              <div className="p-0 max-h-64 overflow-y-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 bg-slate-50 uppercase sticky top-0">
                    <tr>
                      <th className="px-5 py-3 font-medium">Column</th>
                      <th className="px-5 py-3 font-medium text-right">Missing %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCategorical.length > 0 ? (
                      filteredCategorical.map((col) => (
                        <tr key={col} className="hover:bg-slate-50">
                          <td className="px-5 py-2.5 font-medium text-slate-700">{col}</td>
                          <td className="px-5 py-2.5 text-slate-600 font-mono text-xs text-right">
                            {profile.missing_values.percentages[col]?.toFixed(1) || '0.0'}%
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={2} className="px-5 py-4 text-center text-slate-500">
                          No matching categorical columns
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {Object.keys(profile.numerical_statistics).length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
                <h3 className="font-semibold text-slate-800 text-sm">Numerical Range &amp; IQR Outliers</h3>
              </div>
              <div className="p-0 max-h-64 overflow-y-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 bg-slate-50 uppercase sticky top-0">
                    <tr>
                      <th className="px-5 py-3 font-medium">Column</th>
                      <th className="px-5 py-3 font-medium">Min / Max</th>
                      <th className="px-5 py-3 font-medium text-right">IQR Outliers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(profile.numerical_statistics)
                      .slice(0, 15)
                      .map(([col, stats]) => {
                        const outlier = profile.outliers_iqr?.[col];
                        return (
                          <tr key={col} className="hover:bg-slate-50">
                            <td className="px-5 py-2.5 font-medium text-slate-700">{col}</td>
                            <td className="px-5 py-2.5 text-slate-600 font-mono text-xs">
                              {stats?.min != null ? Number(stats.min).toFixed(2) : '-'} /{' '}
                              {stats?.max != null ? Number(stats.max).toFixed(2) : '-'}
                            </td>
                            <td className="px-5 py-2.5 text-right text-slate-700 font-mono text-xs">
                              {outlier ? `${outlier.outliers_count} (${outlier.outliers_percentage.toFixed(1)}%)` : '0 (0.0%)'}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
