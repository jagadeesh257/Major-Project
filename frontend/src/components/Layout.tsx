import { useEffect, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Database, Activity, History, FileStack, BarChart3, LineChart, CheckCircle2, XCircle, Settings2 } from 'lucide-react';
import { apiClient, getApiBaseUrl, setApiBaseUrl } from '../api/client';
import { useAppContext } from '../context/appContextDef';

export default function Layout() {
  const location = useLocation();
  const { fileName, profile } = useAppContext();
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [editingApi, setEditingApi] = useState(false);
  const [apiInput, setApiInput] = useState(() => getApiBaseUrl());

  const checkHealth = () => {
    setApiOnline(null);
    apiClient
      .get('/models')
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  };

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get('/models')
      .then(() => {
        if (!cancelled) setApiOnline(true);
      })
      .catch(() => {
        if (!cancelled) setApiOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const navItems = [
    { path: '/', label: 'Overview', icon: LayoutDashboard },
    { path: '/dataset', label: 'Dataset', icon: Database },
    { path: '/experiment', label: 'Experiment', icon: Activity },
    { path: '/results', label: 'Results', icon: BarChart3 },
    { path: '/compare', label: 'Compare', icon: LineChart },
    { path: '/history', label: 'History', icon: History },
  ];

  const pageTitle = location.pathname.startsWith('/analysis')
    ? 'Research Analysis'
    : navItems.find(i => i.path === location.pathname)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col shrink-0">
        <div className="p-6 border-b border-slate-800">
          <h1 className="text-lg font-bold text-white flex items-center gap-2.5 tracking-tight">
            <span className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <FileStack size={18} />
            </span>
            DQ Research
          </h1>
          <p className="text-xs text-slate-400 mt-1.5">Tabular Data Quality Workbench</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path || (location.pathname.startsWith(item.path) && item.path !== '/');
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon size={18} className={isActive ? 'text-white' : 'text-slate-400'} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
          {fileName && profile && (
            <div className="bg-slate-800/80 border border-slate-700 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Active Dataset</div>
              <div className="text-slate-100 font-medium truncate mt-0.5" title={fileName}>{fileName}</div>
              <div className="text-slate-400 mt-0.5">
                {profile.shape.rows.toLocaleString()} rows · {profile.shape.columns} cols
              </div>
            </div>
          )}

          <div className="space-y-2 px-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>Backend API</span>
              <div className="flex items-center gap-2">
                {apiOnline === null ? (
                  <span className="text-slate-400">Checking...</span>
                ) : apiOnline ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 size={13} /> Online
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                    <XCircle size={13} /> Offline
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setEditingApi((v) => !v)}
                  title="Configure Backend API URL"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <Settings2 size={13} />
                </button>
              </div>
            </div>

            {editingApi && (
              <div className="bg-slate-800/90 border border-slate-700 rounded-lg p-2 space-y-1.5">
                <input
                  type="text"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  placeholder="https://your-api.onrender.com"
                  className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100 text-[11px] focus:outline-none focus:border-blue-500"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const saved = setApiBaseUrl(apiInput);
                      setApiInput(saved);
                      setEditingApi(false);
                      checkHealth();
                    }}
                    className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium"
                  >
                    Connect
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0 z-10">
          <h2 className="text-lg font-semibold text-slate-800">{pageTitle}</h2>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Leakage-Free 80/20 Split · McNemar&apos;s Test · SHAP Explainability
          </span>
        </header>
        <div className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
