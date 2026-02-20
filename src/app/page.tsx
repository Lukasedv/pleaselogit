import Link from "next/link";

export default function Home() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">
        Welcome to PleaseLogIt
      </h1>
      <p className="text-gray-600 mb-8 text-lg">
        Manage your compliance logging, audit trails, and project scans in one
        place.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <Link
          href="/projects"
          className="block rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
        >
          <span className="text-2xl mb-3 block">📦</span>
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            Projects
          </h2>
          <p className="text-sm text-gray-500">
            View and manage your projects and their compliance status.
          </p>
        </Link>

        <Link
          href="/settings"
          className="block rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
        >
          <span className="text-2xl mb-3 block">⚙️</span>
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            Settings
          </h2>
          <p className="text-sm text-gray-500">
            Configure your account, integrations, and notification preferences.
          </p>
        </Link>
      </div>
    </div>
  );
}
