"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Alert from "@/components/ui/Alert";

interface BuildResultProps {
  shopDomain: string;
  success: boolean;
  summary: {
    productsCreated: number;
    productsUpdated: number;
    productsFailed: number;
    collectionsCreated: number;
    collectionsFailed: number;
    pagesCreated: number;
    pagesFailed: number;
    seoOptimized: number;
    manualActionsRequired: string[];
  };
  errors: string[];
  onGenerateGMC: () => Promise<{ csv: string; summaryText: string } | null>;
  onReset: () => void;
}

export default function BuildResult({
  shopDomain,
  success,
  summary,
  errors,
  onGenerateGMC,
  onReset,
}: BuildResultProps) {
  const [generatingGMC, setGeneratingGMC] = useState(false);
  const [gmcResult, setGmcResult] = useState<{ csv: string; summaryText: string } | null>(null);

  const totalApplied = summary.productsCreated + summary.productsUpdated + 
    summary.collectionsCreated + summary.pagesCreated;
  const totalFailed = summary.productsFailed + summary.collectionsFailed + summary.pagesFailed;
  const successRate = totalApplied > 0 
    ? Math.round((totalApplied / (totalApplied + totalFailed)) * 100) 
    : 0;

  const handleGenerateGMC = async () => {
    setGeneratingGMC(true);
    try {
      const result = await onGenerateGMC();
      if (result) {
        setGmcResult(result);
      }
    } finally {
      setGeneratingGMC(false);
    }
  };

  const handleDownloadGMC = () => {
    if (!gmcResult) return;
    
    const blob = new Blob([gmcResult.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "google_merchant_feed.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Main Result Card */}
      <Card className="text-center py-8">
        {success ? (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">
              Store Build Complete!
            </h2>
            <p className="text-slate-600">
              Your Shopify store has been successfully configured.
            </p>
          </>
        ) : (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 bg-amber-100 rounded-full mb-4">
              <svg className="w-8 h-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">
              Partial Build Complete
            </h2>
            <p className="text-slate-600">
              Some items could not be applied. See details below.
            </p>
          </>
        )}
      </Card>

      {/* Summary Stats */}
      <Card>
        <h3 className="text-lg font-semibold text-slate-900 mb-4">Build Summary</h3>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="text-sm">
            <span className="text-slate-600">Store:</span>{" "}
            <span className="font-medium">{shopDomain}</span>
          </div>
          <div className="text-sm">
            <span className="text-slate-600">Success Rate:</span>{" "}
            <span className={`font-medium ${successRate >= 90 ? "text-green-600" : successRate >= 70 ? "text-amber-600" : "text-red-600"}`}>
              {successRate}%
            </span>
          </div>
        </div>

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

        {totalFailed > 0 && (
          <div className="mt-4 bg-red-50 rounded-lg p-4">
            <div className="font-medium text-red-800">
              {totalFailed} items failed to apply
            </div>
            {summary.productsFailed > 0 && (
              <div className="text-sm text-red-600">• {summary.productsFailed} products</div>
            )}
            {summary.collectionsFailed > 0 && (
              <div className="text-sm text-red-600">• {summary.collectionsFailed} collections</div>
            )}
            {summary.pagesFailed > 0 && (
              <div className="text-sm text-red-600">• {summary.pagesFailed} pages</div>
            )}
          </div>
        )}
      </Card>

      {/* Manual Actions */}
      {summary.manualActionsRequired.length > 0 && (
        <Alert type="warning" title="Manual Actions Required">
          <ul className="space-y-2 mt-2">
            {summary.manualActionsRequired.map((action, i) => (
              <li key={i} className="flex items-start gap-2">
                <span>⚠️</span>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {/* Errors */}
      {errors.length > 0 && (
        <Alert type="error" title="Errors Encountered">
          <ul className="space-y-1 mt-2 max-h-40 overflow-y-auto">
            {errors.slice(0, 10).map((error, i) => (
              <li key={i} className="text-sm">• {error}</li>
            ))}
            {errors.length > 10 && (
              <li className="text-sm font-medium">... and {errors.length - 10} more errors</li>
            )}
          </ul>
        </Alert>
      )}

      {/* GMC Feed */}
      <Card>
        <h3 className="text-lg font-semibold text-slate-900 mb-4">
          Google Merchant Center Feed
        </h3>

        {!gmcResult ? (
          <div className="text-center py-4">
            <p className="text-slate-600 mb-4">
              Generate a product feed for Google Merchant Center / Google Shopping.
            </p>
            <Button onClick={handleGenerateGMC} loading={generatingGMC}>
              Generate GMC Feed
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <pre className="bg-slate-50 p-4 rounded-lg text-sm text-slate-700 overflow-x-auto whitespace-pre-wrap">
              {gmcResult.summaryText}
            </pre>
            <Button onClick={handleDownloadGMC} variant="success">
              Download google_merchant_feed.csv
            </Button>
          </div>
        )}
      </Card>

      {/* Actions */}
      <Card>
        <h3 className="text-lg font-semibold text-slate-900 mb-4">Next Steps</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <a
            href={`https://${shopDomain}/admin`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <div className="p-2 bg-blue-100 rounded-lg">
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <div>
              <div className="font-medium text-slate-900">Open Shopify Admin</div>
              <div className="text-sm text-slate-600">Review and manage your store</div>
            </div>
          </a>

          <a
            href={`https://${shopDomain}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <div className="p-2 bg-green-100 rounded-lg">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </div>
            <div>
              <div className="font-medium text-slate-900">View Storefront</div>
              <div className="text-sm text-slate-600">See your live store</div>
            </div>
          </a>
        </div>

        <div className="mt-6 pt-6 border-t">
          <Button onClick={onReset} variant="outline" className="w-full">
            Build Another Store
          </Button>
        </div>
      </Card>
    </div>
  );
}
