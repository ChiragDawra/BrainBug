import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Repeat, ScanSearch, Sparkles, Wrench } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { analyzeCode, errorMessage, type AnalyzeResponse } from '../../services/api';

const LANGUAGES = ['Auto-detect', 'Python', 'JavaScript', 'TypeScript', 'Java'];

const SEVERITY_STYLE: Record<string, string> = {
  high: 'text-red-400 border-red-500/40 bg-red-500/10',
  medium: 'text-yellow-400 border-yellow-500/40 bg-yellow-500/10',
  low: 'text-blue-400 border-blue-500/40 bg-blue-500/10',
};

/** Paste code, get a review, and every real bug joins your history. */
export function Analyze() {
  const [code, setCode] = useState('');
  const [filePath, setFilePath] = useState('');
  const [language, setLanguage] = useState('Auto-detect');
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      setResult(
        await analyzeCode({
          code,
          filePath: filePath || undefined,
          language: language === 'Auto-detect' ? undefined : language,
        }),
      );
    } catch (err) {
      setError(errorMessage(err, 'The analysis failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl mb-2">
          <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Analyze Code</span>
        </h2>
        <p className="text-gray-400">
          Paste code you are unsure about. BrainBug checks it, explains the bug, and remembers it so it can warn you next time.
        </p>
      </div>

      <Card className="bg-[#161b22] border-gray-800">
        <CardContent className="pt-6">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="filePath" className="text-gray-300">File path (optional)</Label>
                <Input
                  id="filePath"
                  placeholder="my-project/src/utils.py"
                  value={filePath}
                  onChange={(e) => setFilePath(e.target.value)}
                  className="bg-[#0d1117] border-gray-700 text-white"
                />
                <p className="text-xs text-gray-500">The first folder is used as the project name in Analytics.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="language" className="text-gray-300">Language</Label>
                <select
                  id="language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full h-9 rounded-md bg-[#0d1117] border border-gray-700 text-white px-3 text-sm"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="code" className="text-gray-300">Code</Label>
              <Textarea
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={14}
                spellCheck={false}
                placeholder={'def average(numbers):\n    return sum(numbers) / len(numbers)'}
                className="font-mono text-sm bg-[#0d1117] border-gray-700 text-gray-100"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={busy || !code.trim()}
              className="bg-gradient-to-r from-cyan-500 to-purple-500 hover:from-cyan-600 hover:to-purple-600"
            >
              <ScanSearch className="h-4 w-4 mr-2" />
              {busy ? 'Analysing…' : 'Analyze'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {result && <Result result={result} />}
    </div>
  );
}

function Result({ result }: { result: AnalyzeResponse }) {
  const { analysis, repeat, findings } = result;
  return (
    <div className="space-y-6" data-testid="analysis-result">
      {repeat && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-pink-500/40 bg-pink-500/10">
          <Repeat className="h-5 w-5 text-pink-400 mt-0.5" />
          <p className="text-sm text-gray-200">
            You have made this kind of mistake before: <strong>{repeat.bugType}</strong>, {repeat.count} earlier time
            {repeat.count === 1 ? '' : 's'}. See them in <Link to="/bug-history" className="text-cyan-400 underline">Bug History</Link>.
          </p>
        </div>
      )}

      <Card className={analysis.hasBug ? 'bg-gradient-to-br from-yellow-500/5 to-red-500/5 border-yellow-500/30' : 'bg-gradient-to-br from-green-500/5 to-emerald-500/5 border-green-500/30'}>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {analysis.hasBug ? <AlertTriangle className="h-5 w-5 text-yellow-400" /> : <CheckCircle2 className="h-5 w-5 text-green-400" />}
              <CardTitle className="text-white">{analysis.bugType}</CardTitle>
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span>{result.language}</span>
              <span>Quality {result.qualityScore}/10</span>
              <span className="flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                {result.source === 'gemini' ? 'AI review' : 'Built-in checks'}
              </span>
            </div>
          </div>
          {result.aiError && <p className="text-xs text-yellow-400 mt-2">{result.aiError}</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          <Section title="Root cause" colour="text-cyan-400">{analysis.rootCause}</Section>
          <Section title="How to avoid it" colour="text-green-400">{analysis.recommendation}</Section>
          <div className="p-4 rounded-lg bg-[#0d1117] border border-gray-800">
            <h4 className="text-sm mb-2 text-purple-400 flex items-center gap-2">
              <Wrench className="h-4 w-4" /> Suggested fix
            </h4>
            <pre className="text-sm text-gray-200 whitespace-pre-wrap font-mono">{analysis.suggestedFix}</pre>
          </div>
          <p className="text-xs text-gray-500">
            {result.saved ? 'Saved to your bug history.' : 'Nothing was saved, because no bug was found.'}
          </p>
        </CardContent>
      </Card>

      {findings.length > 0 && (
        <Card className="bg-[#161b22] border-gray-800">
          <CardHeader>
            <CardTitle className="text-white text-base">Checks that fired ({findings.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {findings.map((f, i) => (
              <div key={`${f.rule}-${f.line}-${i}`} className="p-3 rounded-lg bg-[#0d1117] border border-gray-800">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className={`text-xs px-2 py-0.5 rounded border ${SEVERITY_STYLE[f.severity]}`}>{f.severity}</span>
                  <span className="text-sm text-gray-100">{f.bugType}</span>
                  <span className="text-xs text-gray-500">line {f.line}</span>
                </div>
                {f.snippet && <code className="block text-xs text-gray-400 font-mono mb-1 overflow-x-auto">{f.snippet}</code>}
                <p className="text-sm text-gray-300">{f.message}</p>
                {f.fix && <p className="text-xs text-green-400 mt-1">{f.fix}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Section({ title, colour, children }: { title: string; colour: string; children: React.ReactNode }) {
  return (
    <div className="p-4 rounded-lg bg-[#0d1117] border border-gray-800">
      <h4 className={`text-sm mb-2 ${colour}`}>{title}</h4>
      <p className="text-sm text-gray-300 whitespace-pre-wrap">{children}</p>
    </div>
  );
}
