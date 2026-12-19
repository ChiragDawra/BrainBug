import { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, Filter, Repeat, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Button } from '../ui/button';
import { deleteBug, errorMessage, getBugHistory, getBugTypes, type BugRecord } from '../../services/api';

interface Filters {
  date: 'all' | 'today' | 'week' | 'month' | 'year';
  type: string;
}

const DATE_LABELS: Record<Filters['date'], string> = {
  all: 'All dates',
  today: 'Today',
  week: 'Last 7 days',
  month: 'Last 30 days',
  year: 'Last year',
};

export function BugHistory() {
  const [filters, setFilters] = useState<Filters>({ date: 'all', type: 'all' });
  const [bugTypes, setBugTypes] = useState<string[]>([]);
  const [bugs, setBugs] = useState<BugRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getBugHistory({ ...filters, page })
      .then((res) => {
        if (cancelled) return;
        setBugs((prev) => (page === 1 ? res.data : [...prev, ...res.data]));
        setTotalPages(res.pagination.totalPages);
        setTotal(res.pagination.total);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, 'Could not load bug history.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filters, page]);

  useEffect(() => {
    getBugTypes().then(setBugTypes).catch(() => setBugTypes([]));
  }, []);

  const change = (patch: Partial<Filters>) => {
    setPage(1);
    setFilters((f) => ({ ...f, ...patch }));
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this bug from your history? Your stats will be recalculated without it.')) return;
    try {
      await deleteBug(id);
      setBugs((b) => b.filter((x) => x.id !== id));
      setTotal((n) => n - 1);
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the entry.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl mb-2">
          <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Bug History</span>
        </h2>
        <p className="text-gray-400">Every bug BrainBug has found in your code, newest first</p>
      </div>

      <Card className="bg-gradient-to-br from-cyan-500/5 to-purple-500/5 border-cyan-500/30">
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-400" />
              <span className="text-sm text-gray-400">Filters:</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-400" />
              <Select value={filters.date} onValueChange={(value) => change({ date: value as Filters['date'] })}>
                <SelectTrigger className="w-[180px] bg-[#0d1117] border-gray-700">
                  <SelectValue placeholder="Filter by date" />
                </SelectTrigger>
                <SelectContent className="bg-[#161b22] border-gray-700">
                  {Object.entries(DATE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-gray-400" />
              <Select value={filters.type} onValueChange={(value) => change({ type: value })}>
                <SelectTrigger className="w-[220px] bg-[#0d1117] border-gray-700">
                  <SelectValue placeholder="Filter by bug type" />
                </SelectTrigger>
                <SelectContent className="bg-[#161b22] border-gray-700">
                  <SelectItem value="all">All bug types</SelectItem>
                  {bugTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {(filters.date !== 'all' || filters.type !== 'all') && (
              <Button variant="outline" size="sm" onClick={() => change({ date: 'all', type: 'all' })} className="bg-[#0d1117] border-gray-700 hover:bg-gray-800">
                Clear filters
              </Button>
            )}
            <span className="ml-auto text-sm text-gray-500">{total} bug{total === 1 ? '' : 's'}</span>
          </div>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">{error}</p>
      )}

      {!loading && !error && bugs.length === 0 && (
        <Card className="bg-[#161b22] border-gray-800">
          <CardContent className="py-12 text-center">
            <AlertTriangle className="h-12 w-12 text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400">No bugs found matching your filters</p>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {bugs.map((bug) => (
          <Card key={bug.id} className="bg-[#161b22] border-gray-800 hover:border-cyan-500/50 transition-colors">
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-yellow-500 mt-1 shrink-0" />
                  <div>
                    <CardTitle className="text-lg flex flex-wrap items-center gap-2">
                      {bug.type}
                      {bug.isRepeat && (
                        <span className="text-xs px-2 py-0.5 rounded border border-pink-500/40 bg-pink-500/10 text-pink-300 flex items-center gap-1">
                          <Repeat className="h-3 w-3" /> repeat
                        </span>
                      )}
                    </CardTitle>
                    <p className="text-sm text-gray-400 mt-1">
                      {bug.file}
                      {bug.line ? <span className="text-blue-400">:{bug.line}</span> : null} · {bug.language} ·{' '}
                      {bug.source === 'gemini' ? 'AI review' : 'built-in checks'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-500 whitespace-nowrap">
                    {new Date(bug.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                  <button onClick={() => remove(bug.id)} className="text-gray-500 hover:text-red-400" aria-label="Delete this bug">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-gray-300">{bug.rootCause}</p>
              <div className="bg-[#0d1117] rounded-lg p-4 border border-gray-800">
                <span className="text-xs text-gray-500">Suggested fix</span>
                <pre className="text-sm text-gray-300 overflow-x-auto whitespace-pre-wrap font-mono mt-1">{bug.suggestedFix}</pre>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {loading && <p className="text-gray-400 animate-pulse text-center">Loading bug history…</p>}
      {!loading && page < totalPages && (
        <div className="text-center">
          <Button variant="outline" onClick={() => setPage((p) => p + 1)} className="bg-[#0d1117] border-gray-700 hover:bg-gray-800">
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
