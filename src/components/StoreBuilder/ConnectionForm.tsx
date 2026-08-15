"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Card, { CardHeader } from "@/components/ui/Card";
import Alert from "@/components/ui/Alert";

interface ConnectionTestResult {
  connected: boolean;
  shopInfo?: {
    name: string;
    myshopifyDomain: string;
    currencyCode: string;
  };
  readAccess: boolean;
  writeAccess: boolean;
  permissions: {
    products: boolean;
    collections: boolean;
    pages: boolean;
    themes: boolean;
    navigation: boolean;
  };
  productCount?: number;
  errors?: string[];
}

interface ConnectionFormProps {
  onConnectionVerified: (config: {
    shopDomain: string;
    accessToken: string;
    shopName: string;
    currency: string;
    productCount: number;
    writeAccess: boolean;
  }) => void;
}

export default function ConnectionForm({ onConnectionVerified }: ConnectionFormProps) {
  const [shopDomain, setShopDomain] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<ConnectionTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTest = async () => {
    if (!shopDomain || !accessToken) {
      setError("Please enter both shop domain and access token");
      return;
    }

    setTesting(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/shopify/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopDomain: shopDomain.trim(),
          accessToken: accessToken.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Connection test failed");
        return;
      }

      setResult(data);

      if (data.connected && data.writeAccess) {
        onConnectionVerified({
          shopDomain: shopDomain.trim(),
          accessToken: accessToken.trim(),
          shopName: data.shopInfo?.name || shopDomain,
          currency: data.shopInfo?.currencyCode || "USD",
          productCount: data.productCount || 0,
          writeAccess: data.writeAccess,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Shopify Connection"
        subtitle="Connect your Shopify store to get started"
        icon={
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
          </svg>
        }
      />

      <div className="space-y-4">
        <Input
          label="Shop Domain"
          placeholder="your-store.myshopify.com"
          value={shopDomain}
          onChange={(e) => setShopDomain(e.target.value)}
          helperText="Enter your Shopify store domain (e.g., example.myshopify.com)"
        />

        <Input
          label="Admin API Access Token"
          type="password"
          placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
          value={accessToken}
          onChange={(e) => setAccessToken(e.target.value)}
          helperText="Your Shopify Admin API access token with read/write permissions"
        />

        <Button onClick={handleTest} loading={testing} className="w-full">
          Test Connection
        </Button>

        {error && (
          <Alert type="error" title="Connection Error">
            {error}
          </Alert>
        )}

        {result && (
          <div className="mt-4 p-4 bg-slate-50 rounded-lg space-y-3">
            <div className="flex items-center gap-2">
              <span className={`text-lg ${result.connected ? "text-green-600" : "text-red-600"}`}>
                {result.connected ? "🟢" : "🔴"}
              </span>
              <span className="font-medium">
                {result.connected ? "Connected" : "Not Connected"}
              </span>
            </div>

            {result.connected && result.shopInfo && (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-slate-600">Shop:</div>
                  <div className="font-medium">{result.shopInfo.name}</div>
                  <div className="text-slate-600">Domain:</div>
                  <div className="font-medium">{result.shopInfo.myshopifyDomain}</div>
                  <div className="text-slate-600">Currency:</div>
                  <div className="font-medium">{result.shopInfo.currencyCode}</div>
                  <div className="text-slate-600">Products:</div>
                  <div className="font-medium">{result.productCount?.toLocaleString() || "0"}</div>
                </div>

                <div className="pt-2 border-t">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={result.writeAccess ? "text-green-600" : "text-red-600"}>
                      {result.writeAccess ? "🟢" : "🔴"}
                    </span>
                    <span className="font-medium">
                      Write Access: {result.writeAccess ? "Available" : "Not Available"}
                    </span>
                  </div>

                  <div className="text-sm text-slate-600">
                    <div>Permissions:</div>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      <div>{result.permissions.products ? "🟢" : "🔴"} Products</div>
                      <div>{result.permissions.collections ? "🟢" : "🔴"} Collections</div>
                      <div>{result.permissions.pages ? "🟢" : "🔴"} Pages</div>
                      <div>{result.permissions.themes ? "🟢" : "🔴"} Themes</div>
                      <div>{result.permissions.navigation ? "🟢" : "🔴"} Navigation</div>
                    </div>
                  </div>
                </div>

                {!result.writeAccess && (
                  <Alert type="error" title="Write Access Required">
                    <p>The application can read your store but cannot modify it.</p>
                    <p className="mt-2">Required Shopify permissions:</p>
                    <ul className="list-disc list-inside mt-1">
                      <li>write_products</li>
                      <li>write_content</li>
                      <li>write_themes</li>
                    </ul>
                    <p className="mt-2">Please use a token with write permissions.</p>
                  </Alert>
                )}
              </>
            )}

            {result.errors && result.errors.length > 0 && (
              <Alert type="error" title="Connection Errors">
                <ul className="list-disc list-inside">
                  {result.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </Alert>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
