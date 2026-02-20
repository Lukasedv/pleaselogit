"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

const SOURCE_ICONS: Record<string, string> = {
  email: "📧",
  teams_chat: "💬",
  teams_channel: "📢",
  meeting: "🎤",
};

const SENTIMENT_STYLES: Record<string, string> = {
  positive: "bg-green-100 text-green-700",
  negative: "bg-red-100 text-red-700",
  neutral: "bg-gray-100 text-gray-600",
  mixed: "bg-yellow-100 text-yellow-700",
};

const PRIORITY_STYLES: Record<string, string> = {
  critical: "bg-red-100 text-red-700",
  high: "bg-orange-100 text-orange-700",
  medium: "bg-yellow-100 text-yellow-700",
  low: "bg-green-100 text-green-700",
};

const STATUS_STYLES: Record<string, string> = {
  new: "bg-blue-100 text-blue-700",
  linked: "bg-green-100 text-green-700",
  dismissed: "bg-gray-100 text-gray-500",
};

interface FeedbackItem {
  id: string;
  source: string;
  sourceDetail: string | null;
  content: string;
  summary: string | null;
  sentiment: string | null;
  priority: string | null;
  status: string;
  githubIssueNumber: number | null;
  githubIssueUrl: string | null;
  isNewIssue: boolean;
  scanRunId: string | null;
  createdAt: string;
}

interface ProjectInfo {
  id: string;
  name: string;
  githubRepo: string;
}

export default function FeedbackDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialScanRunId = searchParams.get("scanRunId");

  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sentimentFilter, setSentimentFilter] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [scanRunId, setScanRunId] = useState<string>(initialScanRunId || "");

  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [issueInput, setIssueInput] = useState("");

  const loadProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${id}`);
      if (!res.ok) throw new Error("Failed to load project");
      const data = await res.json();
      setProject({ id: data.id, name: data.name, githubRepo: data.githubRepo });
    } catch {
      // project info is optional for the page to work
    }
  }, [id]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (sentimentFilter) params.set("sentiment", sentimentFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      if (scanRunId) params.set("scanRunId", scanRunId);
      params.set("sort", "createdAt");
      params.set("order", "desc");

      const res = await fetch(`/api/projects/${id}/feedback?${params}`);
      if (!res.ok) throw new Error("Failed to load feedback");
      const data = await res.json();
      setItems(data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [id, statusFilter, sentimentFilter, priorityFilter, scanRunId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  async function handleDismiss(feedbackId: string) {
    try {
      const res = await fetch(`/api/projects/${id}/feedback/${feedbackId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "dismissed" }),
      });
      if (!res.ok) throw new Error("Failed to dismiss");
      await loadFeedback();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to dismiss");
    }
  }

  async function handleLinkIssue(feedbackId: string) {
    const num = parseInt(issueInput, 10);
    if (!num || num < 1) {
      alert("Please enter a valid issue number");
      return;
    }
    try {
      const issueUrl = project
        ? `https://github.com/${project.githubRepo}/issues/${num}`
        : undefined;
      const res = await fetch(`/api/projects/${id}/feedback/${feedbackId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "linked",
          githubIssueNumber: num,
          githubIssueUrl: issueUrl,
        }),
      });
      if (!res.ok) throw new Error("Failed to link issue");
      setLinkingId(null);
      setIssueInput("");
      await loadFeedback();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to link issue");
    }
  }

  function FilterButton({
    label,
    value,
    current,
    onChange,
  }: {
    label: string;
    value: string;
    current: string;
    onChange: (v: string) => void;
  }) {
    const active = current === value;
    return (
      <button
        onClick={() => onChange(value)}
        className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
          active
            ? "bg-blue-600 text-white"
            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
        }`}
      >
        {label}
      </button>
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
        <Link href={`/projects/${id}`} className="hover:text-blue-600 transition-colors">
          {project?.name || "…"}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">Feedback</span>
      </nav>

      <h1 className="text-2xl font-bold text-gray-900 mb-6">Feedback Dashboard</h1>

      {/* Summary Stats */}
      {!loading && !error && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          {[
            { label: "Total", count: items.length, bg: "bg-white", text: "text-gray-900", border: "border-gray-200" },
            { label: "New", count: items.filter((i) => i.status === "new").length, bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
            { label: "Matched", count: items.filter((i) => i.status === "linked" && !i.isNewIssue).length, bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" },
            { label: "Auto-created", count: items.filter((i) => i.status === "linked" && i.isNewIssue).length, bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
            { label: "Dismissed", count: items.filter((i) => i.status === "dismissed").length, bg: "bg-gray-50", text: "text-gray-500", border: "border-gray-200" },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`${stat.bg} ${stat.border} border rounded-xl p-3 text-center shadow-sm`}
            >
              <p className={`text-2xl font-bold ${stat.text}`}>{stat.count}</p>
              <p className="text-xs font-medium text-gray-500 mt-0.5">{stat.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm mb-6">
        <div className="flex flex-wrap gap-4">
          <div>
            <span className="text-xs font-medium text-gray-500 block mb-1">Status</span>
            <div className="flex gap-1">
              <FilterButton label="All" value="" current={statusFilter} onChange={setStatusFilter} />
              <FilterButton label="New" value="new" current={statusFilter} onChange={setStatusFilter} />
              <FilterButton label="Linked" value="linked" current={statusFilter} onChange={setStatusFilter} />
              <FilterButton label="Dismissed" value="dismissed" current={statusFilter} onChange={setStatusFilter} />
            </div>
          </div>
          <div>
            <span className="text-xs font-medium text-gray-500 block mb-1">Sentiment</span>
            <div className="flex gap-1">
              <FilterButton label="All" value="" current={sentimentFilter} onChange={setSentimentFilter} />
              <FilterButton label="Positive" value="positive" current={sentimentFilter} onChange={setSentimentFilter} />
              <FilterButton label="Negative" value="negative" current={sentimentFilter} onChange={setSentimentFilter} />
              <FilterButton label="Neutral" value="neutral" current={sentimentFilter} onChange={setSentimentFilter} />
              <FilterButton label="Mixed" value="mixed" current={sentimentFilter} onChange={setSentimentFilter} />
            </div>
          </div>
          <div>
            <span className="text-xs font-medium text-gray-500 block mb-1">Priority</span>
            <div className="flex gap-1">
              <FilterButton label="All" value="" current={priorityFilter} onChange={setPriorityFilter} />
              <FilterButton label="Critical" value="critical" current={priorityFilter} onChange={setPriorityFilter} />
              <FilterButton label="High" value="high" current={priorityFilter} onChange={setPriorityFilter} />
              <FilterButton label="Medium" value="medium" current={priorityFilter} onChange={setPriorityFilter} />
              <FilterButton label="Low" value="low" current={priorityFilter} onChange={setPriorityFilter} />
            </div>
          </div>
          {scanRunId && (
            <div className="flex items-end">
              <button
                onClick={() => setScanRunId("")}
                className="text-xs text-blue-600 hover:text-blue-800 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
              >
                ✕ Clear scan run filter
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Items */}
      {loading ? (
        <div className="text-center py-12 text-gray-500">Loading feedback…</div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 shadow-sm text-center">
          <p className="text-gray-500 text-sm">No feedback items found matching the current filters.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  {/* Source */}
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-base">
                      {SOURCE_ICONS[item.source] ?? "📝"}
                    </span>
                    <span className="text-sm text-gray-600">
                      {item.sourceDetail || item.source}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Content */}
                  <p className="text-sm text-gray-900 mb-3 break-words">
                    {item.summary || item.content}
                  </p>

                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {item.sentiment && (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                          SENTIMENT_STYLES[item.sentiment] || "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {item.sentiment}
                      </span>
                    )}
                    {item.priority && (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                          PRIORITY_STYLES[item.priority] || "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {item.priority}
                      </span>
                    )}
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        STATUS_STYLES[item.status] || "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.status === "linked" && item.githubIssueNumber && (
                      <>
                        <a
                          href={
                            item.githubIssueUrl ||
                            (project
                              ? `https://github.com/${project.githubRepo}/issues/${item.githubIssueNumber}`
                              : "#")
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                        >
                          🔗 #{item.githubIssueNumber}
                        </a>
                        {item.isNewIssue ? (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-700">
                            ✨ Auto-created
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                            Matched
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-1 shrink-0">
                  {item.status !== "dismissed" && (
                    <button
                      onClick={() => handleDismiss(item.id)}
                      className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
                    >
                      Dismiss
                    </button>
                  )}
                  {item.status === "new" && (
                    <button
                      onClick={() => {
                        setLinkingId(linkingId === item.id ? null : item.id);
                        setIssueInput("");
                      }}
                      className="text-xs text-blue-600 hover:text-blue-800 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                    >
                      Link to Issue
                    </button>
                  )}
                </div>
              </div>

              {/* Link Issue Input */}
              {linkingId === item.id && (
                <div className="mt-3 flex items-center gap-2 pt-3 border-t border-gray-100">
                  <span className="text-xs text-gray-500">Issue #</span>
                  <input
                    type="number"
                    min="1"
                    value={issueInput}
                    onChange={(e) => setIssueInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleLinkIssue(item.id);
                    }}
                    placeholder="123"
                    className="w-24 border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={() => handleLinkIssue(item.id)}
                    className="text-xs bg-blue-600 text-white px-3 py-1 rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Link
                  </button>
                  <button
                    onClick={() => {
                      setLinkingId(null);
                      setIssueInput("");
                    }}
                    className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
