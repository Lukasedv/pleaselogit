"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface ScanRunWithProject {
  id: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  itemsFound: number;
  itemsMatched: number;
  itemsNew: number;
  createdAt: string;
  project: { id: string; name: string };
}

export default function ScansPage() {
  const [scans, setScans] = useState<ScanRunWithProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/scans")
      .then((r) => r.json())
      .then(setScans)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Scans</h1>
      <p className="text-gray-600 mb-6">All scan runs across projects.</p>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Loading scans...</div>
      ) : scans.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm text-center text-sm text-gray-500">
          No scan runs yet.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="px-4 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Started</th>
                <th className="px-4 py-3 font-medium">Found</th>
                <th className="px-4 py-3 font-medium">Matched</th>
                <th className="px-4 py-3 font-medium">New</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {scans.map((scan) => (
                <tr key={scan.id}>
                  <td className="px-4 py-2">
                    <Link
                      href={`/projects/${scan.project.id}`}
                      className="text-blue-600 hover:text-blue-800 font-medium"
                    >
                      {scan.project.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                        scan.status === "completed"
                          ? "bg-green-100 text-green-700"
                          : scan.status === "failed"
                          ? "bg-red-100 text-red-700"
                          : scan.status === "running"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      <span>{scan.status === "pending" ? "🟡" : scan.status === "running" ? "🔵" : scan.status === "completed" ? "🟢" : "🔴"}</span>
                      {scan.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-gray-500">
                    {scan.startedAt ? new Date(scan.startedAt).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-2">{scan.itemsFound}</td>
                  <td className="px-4 py-2">{scan.itemsMatched}</td>
                  <td className="px-4 py-2">{scan.itemsNew}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
