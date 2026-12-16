import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Filter, Loader2, AlertCircle, RefreshCw, ChevronRight } from 'lucide-react';
import { apiClient } from '../api/client';
import { normalizeResearchRun } from '../utils/adaptExperiment';

interface HistoryItem {
  research_run_id: string;
  timestamp: string;
  dataset_name: string;
  corruption_type: string;
  remediation_strategy: string;
  model_name: string;
  status: string;
}

export default function HistoryPage() {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterDataset, setFilterDataset] = useState('All');
  const [filterProblem, setFilterProblem] = useState('All');
  const [filterRemediation, setFilterRemediation] = useState('All');
  const [filterModel, setFilterModel] = useState('All');

  const reloadHistory = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiClient.get('/experiments');
      setRuns(response.data || []);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.detail || err.message || 'Failed to load history.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get('/experiments')
      .then((response) => {
        if (!cancelled) setRuns(response.data || []);
      })
      .catch((err: any) => {
        console.error(err);
        if (!cancelled) setError(err.response?.data?.detail || err.message || 'Failed to load history.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenRun = async (runId: string) => {
    setError(null);
    try {
      const response = await apiClient.get(`/experiments/${runId}`);
      const normalizedResult = normalizeResearchRun(response.data);

      navigate(`/results?run_id=${normalizedResult.research_run_id}`, { state: { result: normalizedResult } });
    } catch (err: any) {
      console.error(err);
      setError('Failed to load full experiment details: ' + (err.response?.data?.detail || err.message));
    }
  };

  // Derive unique filter options
  const datasets = ['All', ...Array.from(new Set(runs.map(r => r.dataset_name)))];
  const problems = ['All', ...Array.from(new Set(runs.map(r => r.corruption_type)))];
  const remediations = ['All', ...Array.from(new Set(runs.map(r => r.remediation_strategy)))];
  const models = ['All', ...Array.from(new Set(runs.map(r => r.model_name)))];

  const filteredRuns = runs.filter(r => {
    if (filterDataset !== 'All' && r.dataset_name !== filterDataset) return false;
    if (filterProblem !== 'All' && r.corruption_type !== filterProblem) return false;
    if (filterRemediation !== 'All' && r.remediation_strategy !== filterRemediation) return false;
    if (filterModel !== 'All' && r.model_name !== filterModel) return false;
    return true;
  });

  const formatDate = (isoString: string) => {
    if (!isoString) return 'Unknown';
    try {
      const d = new Date(isoString);
      return d.toLocaleString(undefined, { 
        month: 'short', day: 'numeric', year: 'numeric', 
        hour: '2-digit', minute: '2-digit' 
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Research History</h2>
          <p className="text-sm text-gray-500 mt-1">View previously executed grouped experiments</p>
        </div>
        <button 
          onClick={reloadHistory}
          disabled={isLoading}
          className="flex items-center gap-2 bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-start gap-3">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <p className="text-sm leading-relaxed">{error}</p>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-700 mr-1">
            <Filter size={16} className="text-slate-400" /> Filters:
          </div>

          <select
            value={filterDataset}
            onChange={e => setFilterDataset(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[130px]"
          >
            {datasets.map(d => <option key={d} value={d}>{d === 'All' ? 'All Datasets' : d}</option>)}
          </select>

          <select 
            value={filterProblem} 
            onChange={e => setFilterProblem(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[130px]"
          >
            {problems.map(p => <option key={p} value={p}>{p === 'All' ? 'All DQ Problems' : p}</option>)}
          </select>
          
          <select 
            value={filterRemediation} 
            onChange={e => setFilterRemediation(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[130px]"
          >
            {remediations.map(r => <option key={r} value={r}>{r === 'All' ? 'All Remediations' : r}</option>)}
          </select>

          <select 
            value={filterModel} 
            onChange={e => setFilterModel(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[130px]"
          >
            {models.map(m => <option key={m} value={m}>{m === 'All' ? 'All Models' : m.replace('_', ' ')}</option>)}
          </select>
        </div>

        <span className="text-xs font-mono text-slate-500 px-2">
          Showing {filteredRuns.length} / {runs.length} runs
        </span>
      </div>

      {/* History List */}
      {isLoading ? (
        <div className="bg-white p-12 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center">
          <Loader2 size={32} className="text-blue-600 animate-spin mb-4" />
          <p className="text-sm text-gray-500">Loading history...</p>
        </div>
      ) : runs.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-96 bg-white rounded-xl border border-dashed border-gray-300 shadow-sm">
          <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
            <History className="text-gray-400" size={24} />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No History Found</h3>
          <p className="text-sm text-gray-500 mb-6 text-center max-w-sm">
            You haven't run any experiments yet. Completed research runs will appear here.
          </p>
          <button 
            onClick={() => navigate('/experiment')}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-medium text-sm hover:bg-blue-700 transition-colors shadow-sm"
          >
            Run an Experiment
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="text-xs text-gray-500 bg-gray-50 uppercase border-b border-gray-200">
                <tr>
                  <th className="px-6 py-4 font-medium">Dataset</th>
                  <th className="px-6 py-4 font-medium">Configuration</th>
                  <th className="px-6 py-4 font-medium">Model</th>
                  <th className="px-6 py-4 font-medium">Status / Date</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRuns.length > 0 ? filteredRuns.map(run => (
                  <tr key={run.research_run_id} className="hover:bg-gray-50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{run.dataset_name}</div>
                      <div className="text-xs text-gray-400 font-mono mt-1 w-24 truncate" title={run.research_run_id}>
                        {run.research_run_id}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium bg-red-50 text-red-700 px-2 py-0.5 rounded inline-flex w-max">
                          {run.corruption_type}
                        </span>
                        <span className="text-xs font-medium bg-green-50 text-green-700 px-2 py-0.5 rounded inline-flex w-max">
                          {run.remediation_strategy}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-700 capitalize">
                      {run.model_name.replace('_', ' ')}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`w-2 h-2 rounded-full ${run.status === 'SUCCESS' ? 'bg-green-500' : 'bg-red-500'}`}></span>
                        <span className="text-xs font-medium text-gray-700">{run.status}</span>
                      </div>
                      <div className="text-xs text-gray-500">{formatDate(run.timestamp)}</div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button 
                        onClick={() => handleOpenRun(run.research_run_id)}
                        className="inline-flex items-center gap-1 bg-white border border-gray-200 text-blue-600 px-3 py-1.5 rounded text-xs font-medium hover:bg-blue-50 hover:border-blue-200 transition-colors"
                      >
                        Open Details <ChevronRight size={14} />
                      </button>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                      No experiments match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
