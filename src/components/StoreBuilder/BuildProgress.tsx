"use client";

import Card from "@/components/ui/Card";
import Progress from "@/components/ui/Progress";

interface BuildStep {
  name: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  message?: string;
}

interface ApplyLogEntry {
  id: string;
  timestamp: string;
  resourceType: string;
  action: string;
  status: string;
  details: Record<string, unknown>;
}

interface BuildProgressProps {
  isBuilding: boolean;
  steps: BuildStep[];
  applyLog: ApplyLogEntry[];
  summary?: {
    productsCreated: number;
    productsUpdated: number;
    productsFailed: number;
    collectionsCreated: number;
    collectionsFailed: number;
    pagesCreated: number;
    pagesFailed: number;
    manualActionsRequired: string[];
  };
}

export default function BuildProgress({
  isBuilding,
  steps,
  applyLog,
  summary,
}: BuildProgressProps) {
  const completedSteps = steps.filter((s) => s.status === "completed").length;
  const totalSteps = steps.length;
  const progress = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;

  const getStatusIcon = (status: BuildStep["status"]) => {
    switch (status) {
      case "completed":
        return <span className="text-green-600">✓</span>;
      case "failed":
        return <span className="text-red-600">✗</span>;
      case "running":
        return (
          <span className="inline-block animate-spin text-blue-600">⟳</span>
        );
      case "skipped":
        return <span className="text-slate-400">○</span>;
      default:
        return <span className="text-slate-300">○</span>;
    }
  };

  const getStatusColor = (status: BuildStep["status"]) => {
    switch (status) {
      case "completed":
        return "text-green-700 bg-green-50";
      case "failed":
        return "text-red-700 bg-red-50";
      case "running":
        return "text-blue-700 bg-blue-50";
      case "skipped":
        return "text-slate-500 bg-slate-50";
      default:
        return "text-slate-400 bg-white";
    }
  };

  return (
    <div className="space-y-6">
      {/* Progress Overview */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">
            {isBuilding ? "Building Your Store..." : "Build Progress"}
          </h3>
          <span className="text-sm font-medium text-slate-600">
            {completedSteps} / {totalSteps} steps
          </span>
        </div>

        <Progress
          value={progress}
          color={isBuilding ? "blue" : progress === 100 ? "green" : "blue"}
          size="lg"
        />

        {/* Steps List */}
        <div className="mt-6 space-y-3">
          {steps.map((step, index) => (
            <div
              key={index}
              className={`flex items-start gap-3 p-3 rounded-lg transition-colors ${getStatusColor(step.status)}`}
            >
              <div className="text-xl leading-none mt-0.5">
                {getStatusIcon(step.status)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium">{step.name}</div>
                {step.message && (
                  <div className="text-sm opacity-75 mt-0.5">{step.message}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Apply Log */}
      {applyLog.length > 0 && (
        <Card>
          <h3 className="text-lg font-semibold text-slate-900 mb-4">
            Apply Log
          </h3>

          <div className="max-h-80 overflow-y-auto space-y-2">
            {applyLog.slice(-20).map((entry, index) => (
              <div
                key={index}
                className={`text-sm p-2 rounded ${
                  entry.status === "APPLIED"
                    ? "bg-green-50 text-green-800"
                    : entry.status === "FAILED"
                    ? "bg-red-50 text-red-800"
                    : entry.status === "APPLYING"
                    ? "bg-blue-50 text-blue-800"
                    : "bg-slate-50 text-slate-600"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {entry.resourceType} - {entry.action}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      entry.status === "APPLIED"
                        ? "bg-green-200"
                        : entry.status === "FAILED"
                        ? "bg-red-200"
                        : "bg-slate-200"
                    }`}
                  >
                    {entry.status}
                  </span>
                </div>
                {entry.details && typeof entry.details === "object" && (
                  <div className="text-xs opacity-75 mt-1">
                    {Object.prototype.hasOwnProperty.call(entry.details, "title") && (
                      <span>Title: {String((entry.details as Record<string, unknown>).title)}</span>
                    )}
                    {Object.prototype.hasOwnProperty.call(entry.details, "shopifyId") && (
                      <span className="ml-2">ID: {String((entry.details as Record<string, unknown>).shopifyId)}</span>
                    )}
                    {Object.prototype.hasOwnProperty.call(entry.details, "error") && (
                      <span className="text-red-600 block">
                        Error: {String((entry.details as Record<string, unknown>).error)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Summary */}
      {summary && !isBuilding && (
        <Card>
          <h3 className="text-lg font-semibold text-slate-900 mb-4">
            Build Summary
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-green-50 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-green-700">
                {summary.productsCreated}
              </div>
              <div className="text-sm text-green-600">Products Created</div>
            </div>

            <div className="bg-blue-50 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-blue-700">
                {summary.productsUpdated}
              </div>
              <div className="text-sm text-blue-600">Products Updated</div>
            </div>

            <div className="bg-green-50 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-green-700">
                {summary.collectionsCreated}
              </div>
              <div className="text-sm text-green-600">Collections</div>
            </div>

            <div className="bg-green-50 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-green-700">
                {summary.pagesCreated}
              </div>
              <div className="text-sm text-green-600">Pages</div>
            </div>
          </div>

          {summary.productsFailed > 0 && (
            <div className="mt-4 bg-red-50 rounded-lg p-4">
              <div className="font-medium text-red-800">
                {summary.productsFailed} products failed to apply
              </div>
              <div className="text-sm text-red-600 mt-1">
                Check the apply log above for details.
              </div>
            </div>
          )}

          {summary.manualActionsRequired.length > 0 && (
            <div className="mt-4 bg-amber-50 rounded-lg p-4">
              <div className="font-medium text-amber-800 mb-2">
                Manual Actions Required
              </div>
              <ul className="text-sm text-amber-700 space-y-1">
                {summary.manualActionsRequired.map((action, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span>⚠️</span>
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
