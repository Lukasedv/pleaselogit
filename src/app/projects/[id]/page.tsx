"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

const CHANNEL_ICONS: Record<string, string> = {
  email: "📧",
  teams_chat: "💬",
  teams_channel: "📢",
  meeting: "🎤",
};

const CHANNEL_LABELS: Record<string, string> = {
  email: "Email",
  teams_chat: "Teams Chat",
  teams_channel: "Teams Channel",
  meeting: "Meeting",
};

const CHANNEL_TYPES = ["email", "teams_chat", "teams_channel", "meeting"] as const;

const PROMPT_TEMPLATES: Record<string, string> = {
  email: `Search through emails to find user feedback about this product or project.
Look for bug reports, feature requests, complaints, and suggestions.
Focus on actionable feedback from the past 7 days.`,
  teams_chat: `Search through Teams chat messages to find user feedback about this product or project.
Look for bug reports, feature requests, complaints, and suggestions.
Focus on actionable feedback from the past 7 days.`,
  teams_channel: `Search through Teams channel messages to find user feedback about this product or project.
Look for bug reports, feature requests, complaints, and suggestions.
Focus on actionable feedback from the past 7 days.`,
  meeting: `Search through meeting transcripts and notes to find user feedback about this product or project.
Look for bug reports, feature requests, complaints, and suggestions discussed in recent meetings.`,
};

interface Trigger {
  id: string;
  channelType: string;
  label: string;
  prompt: string;
  enabled: boolean;
  createdAt: string;
}

interface ScanRun {
  id: string;
  status: string;
  currentStep: string | null;
  startedAt: string | null;
  completedAt: string | null;
  itemsFound: number;
  itemsMatched: number;
  itemsNew: number;
  error: string | null;
  createdAt: string;
}

interface ScanLog {
  id: string;
  level: string;
  message: string;
  detail: string | null;
  createdAt: string;
}

interface Project {
  id: string;
  name: string;
  description: string | null;
  githubRepo: string;
  createdAt: string;
  updatedAt: string;
  triggers: Trigger[];
  scanRuns: ScanRun[];
}

interface TriggerFormData {
  channelType: string;
  label: string;
  prompt: string;
  enabled: boolean;
}

const emptyForm: TriggerFormData = {
  channelType: "email",
  label: "",
  prompt: PROMPT_TEMPLATES["email"],
  enabled: true,
};

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TriggerFormData>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [activeScanLogs, setActiveScanLogs] = useState<ScanLog[]>([]);
  const [viewingLogsScanId, setViewingLogsScanId] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${id}`);
      if (!res.ok) throw new Error(res.status === 404 ? "Project not found" : "Failed to load project");
      setProject(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchScanLogs = useCallback(async (scanRunId: string) => {
    try {
      const res = await fetch(`/api/projects/${id}/scan/${scanRunId}`);
      if (!res.ok) return;
      const data = await res.json();
      setActiveScanLogs(data.logs || []);
    } catch { /* ignore */ }
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  // Auto-poll when any scan is running (project data + logs)
  useEffect(() => {
    const runningScan = project?.scanRuns.find((r) => r.status === "running" || r.status === "pending");
    if (runningScan) {
      setViewingLogsScanId(runningScan.id);
      fetchScanLogs(runningScan.id);
      const interval = setInterval(() => {
        loadProject();
        fetchScanLogs(runningScan.id);
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [project?.scanRuns, loadProject, fetchScanLogs]);

  async function handleRunScan() {
    setScanning(true);
    setScanMessage(null);
    try {
      const res = await fetch(`/api/projects/${id}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Failed to trigger scan");
      setScanMessage("Scan triggered successfully!");
      await loadProject();
      setTimeout(() => setScanMessage(null), 4000);
    } catch (e) {
      setScanMessage(e instanceof Error ? e.message : "Failed to trigger scan");
    } finally {
      setScanning(false);
    }
  }

  function openAddForm() {
    setForm(emptyForm);
    setEditingId(null);
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(trigger: Trigger) {
    setForm({
      channelType: trigger.channelType,
      label: trigger.label,
      prompt: trigger.prompt,
      enabled: trigger.enabled,
    });
    setEditingId(trigger.id);
    setFormError(null);
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim()) {
      setFormError("Label is required");
      return;
    }
    if (!form.prompt.trim()) {
      setFormError("Prompt is required");
      return;
    }
    setSaving(true);
    setFormError(null);

    const payload = {
      channelType: form.channelType,
      label: form.label,
      prompt: form.prompt,
      enabled: form.enabled,
    };

    try {
      const url = editingId
        ? `/api/projects/${id}/triggers/${editingId}`
        : `/api/projects/${id}/triggers`;
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save trigger");
      }
      setShowForm(false);
      setEditingId(null);
      await loadProject();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(triggerId: string) {
    if (!confirm("Delete this scan target?")) return;
    try {
      const res = await fetch(`/api/projects/${id}/triggers/${triggerId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete trigger");
      await loadProject();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to delete trigger");
    }
  }

  async function handleToggle(trigger: Trigger) {
    try {
      const res = await fetch(`/api/projects/${id}/triggers/${trigger.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !trigger.enabled }),
      });
      if (!res.ok) throw new Error("Failed to update trigger");
      await loadProject();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to toggle trigger");
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading project...</div>;
  }

  if (error || !project) {
    return (
      <div>
        <Link href="/projects" className="text-blue-600 hover:text-blue-700 text-sm">
          ← Back to Projects
        </Link>
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mt-4 text-sm">
          {error || "Project not found"}
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="text-sm text-gray-500 mb-4">
        <Link href="/projects" className="hover:text-blue-600 transition-colors">
          Projects
        </Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">{project.name}</span>
      </nav>

      {/* Project Info */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">{project.name}</h1>
        <div className="flex items-center gap-3 text-sm text-gray-500 mb-3">
          <span className="font-mono bg-gray-100 px-2 py-0.5 rounded">{project.githubRepo}</span>
          <span>Created {new Date(project.createdAt).toLocaleDateString()}</span>
        </div>
        {project.description && (
          <p className="text-gray-600 text-sm">{project.description}</p>
        )}
      </div>

      {/* Triggers Section */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Scan Targets</h2>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">{project.triggers.length} total</span>
            <button
              onClick={openAddForm}
              className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors"
            >
              + Add Scan Target
            </button>
          </div>
        </div>

        {/* Inline Form */}
        {showForm && (
          <form onSubmit={handleSubmit} className="bg-gray-50 rounded-lg border border-gray-200 p-4 mb-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">
              {editingId ? "Edit Scan Target" : "New Scan Target"}
            </h3>
            <div className="grid gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Channel Type</label>
                <select
                  value={form.channelType}
                  onChange={(e) => {
                    const ct = e.target.value;
                    setForm({
                      ...form,
                      channelType: ct,
                      prompt: editingId ? form.prompt : (PROMPT_TEMPLATES[ct] || form.prompt),
                    });
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CHANNEL_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {CHANNEL_ICONS[ct]} {CHANNEL_LABELS[ct]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Label</label>
                <input
                  type="text"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="e.g. Support channel feedback, Customer emails"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">A short name to identify this scan target</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  WorkIQ Prompt
                </label>
                <textarea
                  value={form.prompt}
                  onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                  rows={5}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">
                  This is the exact prompt sent to the AI agent via WorkIQ. Edit freely — add specific channel names, date ranges, keywords, or any instructions.
                </p>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, prompt: PROMPT_TEMPLATES[form.channelType] || form.prompt })}
                  className="text-xs text-blue-600 hover:text-blue-800 mt-1"
                >
                  ↺ Reset to template
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trigger-enabled"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <label htmlFor="trigger-enabled" className="text-sm text-gray-700">
                  Enabled
                </label>
              </div>
            </div>
            {formError && (
              <p className="text-sm text-red-600 mt-2">{formError}</p>
            )}
            <div className="flex gap-2 mt-4">
              <button
                type="submit"
                disabled={saving}
                className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {saving ? "Saving…" : editingId ? "Update" : "Create"}
              </button>
              <button
                type="button"
                onClick={cancelForm}
                className="text-sm text-gray-600 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {project.triggers.length === 0 && !showForm ? (
          <p className="text-sm text-gray-500 py-4 text-center">
            No scan targets configured yet. Click &quot;Add Scan Target&quot; to get started.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {project.triggers.map((t) => (
              <div key={t.id} className="py-3 flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-base" title={CHANNEL_LABELS[t.channelType]}>
                      {CHANNEL_ICONS[t.channelType] ?? "❓"}
                    </span>
                    <span className="text-sm font-medium text-gray-900">
                      {t.label}
                    </span>
                    <span className="text-xs text-gray-400">
                      {CHANNEL_LABELS[t.channelType] ?? t.channelType}
                    </span>
                  </div>
                  <pre className="text-xs text-gray-500 mt-1 whitespace-pre-wrap font-mono bg-gray-50 rounded px-2 py-1 border border-gray-100">{t.prompt}</pre>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggle(t)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      t.enabled ? "bg-green-500" : "bg-gray-300"
                    }`}
                    title={t.enabled ? "Disable" : "Enable"}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        t.enabled ? "translate-x-4.5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                  <button
                    onClick={() => openEditForm(t)}
                    className="text-xs text-blue-600 hover:text-blue-800 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(t.id)}
                    className="text-xs text-red-600 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Scan Section */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Scan</h2>
          <button
            onClick={handleRunScan}
            disabled={scanning}
            className="inline-flex items-center gap-2 text-sm bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {scanning && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            )}
            {scanning ? "Triggering…" : "Run Scan"}
          </button>
        </div>
        {scanMessage && (
          <div className={`text-sm px-3 py-2 rounded-lg mb-4 ${
            scanMessage.includes("successfully") ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
          }`}>
            {scanMessage}
          </div>
        )}
        {/* Live Scan Progress */}
        {viewingLogsScanId && (() => {
          const activeScan = project.scanRuns.find(r => r.id === viewingLogsScanId);
          if (!activeScan || (activeScan.status !== "running" && activeScan.status !== "pending" && activeScanLogs.length === 0)) return null;
          
          return (
            <div className="mt-4">
              {activeScan.currentStep && (
                <div className="flex items-center gap-2 mb-3">
                  <svg className="animate-spin h-4 w-4 text-indigo-600" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  <span className="text-sm font-medium text-indigo-700">{activeScan.currentStep}</span>
                </div>
              )}
              <div className="bg-gray-900 rounded-lg p-4 max-h-64 overflow-y-auto font-mono text-xs">
                {activeScanLogs.map((log) => (
                  <div key={log.id} className={`py-0.5 ${
                    log.level === "error" ? "text-red-400" : 
                    log.level === "warn" ? "text-yellow-400" : "text-gray-300"
                  }`}>
                    <span className="text-gray-500">{new Date(log.createdAt).toLocaleTimeString()}</span>{" "}
                    {log.message}
                    {log.detail && <span className="text-gray-500 ml-2">{log.detail}</span>}
                  </div>
                ))}
                {activeScanLogs.length === 0 && (
                  <div className="text-gray-500">Waiting for scan to start...</div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Scan Runs Section */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent Scan Runs</h2>
          <span className="text-sm text-gray-500">{project.scanRuns.length} shown</span>
        </div>
        {project.scanRuns.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">
            No scan runs yet. Click &quot;Run Scan&quot; to get started.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Started</th>
                  <th className="pb-2 font-medium">Completed</th>
                  <th className="pb-2 font-medium">Found</th>
                  <th className="pb-2 font-medium">Matched</th>
                  <th className="pb-2 font-medium">New</th>
                  <th className="pb-2 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {project.scanRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                          run.status === "completed"
                            ? "bg-green-100 text-green-700"
                            : run.status === "failed"
                            ? "bg-red-100 text-red-700"
                            : run.status === "running"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        <span>{run.status === "pending" ? "🟡" : run.status === "running" ? "🔵" : run.status === "completed" ? "🟢" : "🔴"}</span>
                        {run.status}
                      </span>
                    </td>
                    <td className="py-2 text-gray-500">
                      {run.startedAt ? new Date(run.startedAt).toLocaleString() : "—"}
                    </td>
                    <td className="py-2 text-gray-500">
                      {run.completedAt ? new Date(run.completedAt).toLocaleString() : "—"}
                    </td>
                    <td className="py-2">{run.itemsFound}</td>
                    <td className="py-2">{run.itemsMatched}</td>
                    <td className="py-2">{run.itemsNew}</td>
                    <td className="py-2">
                      <Link
                        href={`/projects/${id}/feedback?scanRunId=${run.id}`}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium hover:underline"
                      >
                        View Feedback
                      </Link>
                      <button
                        onClick={() => {
                          if (viewingLogsScanId === run.id) {
                            setViewingLogsScanId(null);
                            setActiveScanLogs([]);
                          } else {
                            setViewingLogsScanId(run.id);
                            fetchScanLogs(run.id);
                          }
                        }}
                        className="text-xs text-gray-500 hover:text-gray-700 font-medium hover:underline ml-2"
                      >
                        {viewingLogsScanId === run.id ? "Hide Logs" : "Logs"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
