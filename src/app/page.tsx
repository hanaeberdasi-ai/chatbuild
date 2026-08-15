"use client";

import { useState } from "react";
import ConnectionForm from "@/components/StoreBuilder/ConnectionForm";
import CSVUpload from "@/components/StoreBuilder/CSVUpload";
import BusinessInfoForm, {
  BusinessInfo,
  ShippingInfo,
  ReturnInfo,
} from "@/components/StoreBuilder/BusinessInfoForm";
import BuildProgress from "@/components/StoreBuilder/BuildProgress";
import BuildResult from "@/components/StoreBuilder/BuildResult";
import Button from "@/components/ui/Button";
import Alert from "@/components/ui/Alert";
import { ParsedProduct } from "@/lib/shopify/types";

type BuildStep = "connect" | "upload" | "configure" | "building" | "complete";

interface ConnectionConfig {
  shopDomain: string;
  accessToken: string;
  shopName: string;
  currency: string;
  productCount: number;
  writeAccess: boolean;
}

interface BuildStepData {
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

interface BuildSummary {
  productsCreated: number;
  productsUpdated: number;
  productsFailed: number;
  collectionsCreated: number;
  collectionsFailed: number;
  pagesCreated: number;
  pagesFailed: number;
  seoOptimized: number;
  manualActionsRequired: string[];
}

export default function HomePage() {
  const [currentStep, setCurrentStep] = useState<BuildStep>("connect");
  const [connectionConfig, setConnectionConfig] = useState<ConnectionConfig | null>(null);
  const [products, setProducts] = useState<ParsedProduct[]>([]);
  const [businessConfig, setBusinessConfig] = useState<{
    targetMarket: string;
    currency: string;
    businessInfo: BusinessInfo;
    shippingInfo: ShippingInfo;
    returnInfo: ReturnInfo;
  } | null>(null);

  // Build state
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildSteps, setBuildSteps] = useState<BuildStepData[]>([]);
  const [applyLog, setApplyLog] = useState<ApplyLogEntry[]>([]);
  const [buildSummary, setBuildSummary] = useState<BuildSummary | null>(null);
  const [buildSuccess, setBuildSuccess] = useState(false);
  const [buildErrors, setBuildErrors] = useState<string[]>([]);

  const handleConnectionVerified = (config: ConnectionConfig) => {
    setConnectionConfig(config);
    setCurrentStep("upload");
  };

  const handleProductsParsed = (parsedProducts: ParsedProduct[]) => {
    setProducts(parsedProducts);
    setCurrentStep("configure");
  };

  const handleBusinessConfigured = (config: {
    targetMarket: string;
    currency: string;
    businessInfo: BusinessInfo;
    shippingInfo: ShippingInfo;
    returnInfo: ReturnInfo;
  }) => {
    setBusinessConfig(config);
  };

  const handleStartBuild = async () => {
    if (!connectionConfig || !businessConfig || products.length === 0) return;

    setCurrentStep("building");
    setIsBuilding(true);
    setBuildSteps([]);
    setApplyLog([]);
    setBuildErrors([]);

    try {
      const response = await fetch("/api/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopDomain: connectionConfig.shopDomain,
          accessToken: connectionConfig.accessToken,
          targetMarket: businessConfig.targetMarket,
          currency: businessConfig.currency,
          businessInfo: businessConfig.businessInfo,
          shippingInfo: businessConfig.shippingInfo,
          returnInfo: businessConfig.returnInfo,
          products,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setBuildErrors([data.error || "Build failed"]);
        setBuildSuccess(false);
      } else {
        setBuildSteps(data.steps || []);
        setApplyLog(data.applyLog || []);
        setBuildSummary(data.summary);
        setBuildSuccess(data.success);
        setBuildErrors(data.errors || []);
      }
    } catch (error) {
      setBuildErrors([error instanceof Error ? error.message : "Build failed"]);
      setBuildSuccess(false);
    } finally {
      setIsBuilding(false);
      setCurrentStep("complete");
    }
  };

  const handleGenerateGMC = async (): Promise<{ csv: string; summaryText: string } | null> => {
    if (!connectionConfig) return null;

    try {
      const response = await fetch("/api/gmc/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopDomain: connectionConfig.shopDomain,
          accessToken: connectionConfig.accessToken,
          currency: businessConfig?.currency || "USD",
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        console.error("GMC generation failed:", data.error);
        return null;
      }

      return {
        csv: data.csv,
        summaryText: data.summaryText,
      };
    } catch (error) {
      console.error("GMC generation error:", error);
      return null;
    }
  };

  const handleReset = () => {
    setCurrentStep("connect");
    setConnectionConfig(null);
    setProducts([]);
    setBusinessConfig(null);
    setBuildSteps([]);
    setApplyLog([]);
    setBuildSummary(null);
    setBuildErrors([]);
  };

  const renderStepIndicator = () => {
    const steps = [
      { key: "connect", label: "Connect" },
      { key: "upload", label: "Upload CSV" },
      { key: "configure", label: "Configure" },
      { key: "building", label: "Build" },
    ];

    const currentIndex = steps.findIndex((s) => s.key === currentStep);

    return (
      <div className="flex items-center justify-center gap-2 mb-8">
        {steps.map((step, index) => (
          <div key={step.key} className="flex items-center">
            <div
              className={`
                flex items-center justify-center w-8 h-8 rounded-full text-sm font-medium
                ${
                  index < currentIndex || currentStep === "complete"
                    ? "bg-green-600 text-white"
                    : index === currentIndex
                    ? "bg-blue-600 text-white"
                    : "bg-slate-200 text-slate-600"
                }
              `}
            >
              {index < currentIndex || currentStep === "complete" ? "✓" : index + 1}
            </div>
            <span
              className={`ml-2 text-sm hidden sm:inline ${
                index <= currentIndex || currentStep === "complete"
                  ? "text-slate-900 font-medium"
                  : "text-slate-500"
              }`}
            >
              {step.label}
            </span>
            {index < steps.length - 1 && (
              <div
                className={`w-8 sm:w-12 h-0.5 mx-2 ${
                  index < currentIndex || currentStep === "complete"
                    ? "bg-green-600"
                    : "bg-slate-200"
                }`}
              />
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-lg">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Shopify Store Builder</h1>
              <p className="text-sm text-slate-600">Build your complete store from CSV</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 py-8 sm:px-6">
        {currentStep !== "complete" && renderStepIndicator()}

        {/* Step 1: Connect */}
        {currentStep === "connect" && (
          <div className="max-w-xl mx-auto">
            <ConnectionForm onConnectionVerified={handleConnectionVerified} />
          </div>
        )}

        {/* Step 2: Upload CSV */}
        {currentStep === "upload" && (
          <div className="max-w-xl mx-auto space-y-6">
            {connectionConfig && (
              <Alert type="success" title="Connected">
                <span>Connected to <strong>{connectionConfig.shopName}</strong></span>
                {connectionConfig.productCount > 0 && (
                  <span> • {connectionConfig.productCount.toLocaleString()} existing products</span>
                )}
              </Alert>
            )}
            <CSVUpload onProductsParsed={handleProductsParsed} />
            <Button variant="outline" onClick={() => setCurrentStep("connect")}>
              ← Back
            </Button>
          </div>
        )}

        {/* Step 3: Configure */}
        {currentStep === "configure" && (
          <div className="max-w-2xl mx-auto space-y-6">
            <Alert type="success" title="Products Ready">
              {products.length.toLocaleString()} products loaded from CSV
            </Alert>

            <BusinessInfoForm
              initialBusinessName={connectionConfig?.shopName}
              initialCurrency={connectionConfig?.currency}
              onSubmit={handleBusinessConfigured}
            />

            {businessConfig && (
              <div className="mt-6">
                <Button
                  onClick={handleStartBuild}
                  size="lg"
                  className="w-full bg-green-600 hover:bg-green-700"
                >
                  🚀 BUILD MY STORE
                </Button>
                <p className="text-center text-sm text-slate-500 mt-2">
                  This will create/update products, collections, and pages in your Shopify store.
                </p>
              </div>
            )}

            <Button variant="outline" onClick={() => setCurrentStep("upload")}>
              ← Back
            </Button>
          </div>
        )}

        {/* Step 4: Building */}
        {currentStep === "building" && (
          <div className="max-w-2xl mx-auto">
            <BuildProgress
              isBuilding={isBuilding}
              steps={buildSteps}
              applyLog={applyLog}
              summary={buildSummary || undefined}
            />
          </div>
        )}

        {/* Step 5: Complete */}
        {currentStep === "complete" && connectionConfig && buildSummary && (
          <div className="max-w-2xl mx-auto">
            <BuildResult
              shopDomain={connectionConfig.shopDomain}
              success={buildSuccess}
              summary={buildSummary}
              errors={buildErrors}
              onGenerateGMC={handleGenerateGMC}
              onReset={handleReset}
            />
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-auto py-8 text-center text-sm text-slate-500">
        <p>
          Shopify Store Builder • Writes real changes to your Shopify store
        </p>
        <p className="mt-1">
          ⚠️ Always verify changes in your Shopify Admin after building
        </p>
      </footer>
    </main>
  );
}
