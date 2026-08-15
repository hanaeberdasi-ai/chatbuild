"use client";

import { useState, useRef, DragEvent, ChangeEvent } from "react";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Alert from "@/components/ui/Alert";
import { ParsedProduct } from "@/lib/shopify/types";

interface CSVParseResult {
  valid: boolean;
  totalRows: number;
  validRows: number;
  productCount: number;
  variantCount: number;
  errors: { row: number; field: string; message: string }[];
  warnings: { row: number; field: string; message: string }[];
  products: ParsedProduct[];
}

interface CSVUploadProps {
  onProductsParsed: (products: ParsedProduct[]) => void;
}

export default function CSVUpload({ onProductsParsed }: CSVUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<CSVParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  };

  const handleFile = async (file: File) => {
    if (!file.name.endsWith(".csv")) {
      setError("Please upload a CSV file");
      return;
    }

    setUploading(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/csv/parse", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to parse CSV");
        return;
      }

      setResult(data);

      if (data.valid && data.products.length > 0) {
        onProductsParsed(data.products);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload CSV");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Product CSV"
        subtitle="Upload your product catalog"
        icon={
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        }
      />

      <div
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer
          ${isDragging ? "border-blue-500 bg-blue-50" : "border-slate-300 hover:border-slate-400"}
        `}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileInput}
        />

        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
            <p className="text-slate-600">Parsing CSV...</p>
          </div>
        ) : (
          <>
            <svg
              className="mx-auto h-12 w-12 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <p className="mt-4 text-slate-600">
              <span className="font-medium text-blue-600">Click to upload</span> or drag and drop
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Shopify-compatible CSV file (products.csv)
            </p>
          </>
        )}
      </div>

      {error && (
        <Alert type="error" title="Upload Error" className="mt-4">
          {error}
        </Alert>
      )}

      {result && (
        <div className="mt-4 space-y-4">
          {result.valid ? (
            <Alert type="success" title="CSV Parsed Successfully">
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div>Total Rows:</div>
                <div className="font-medium">{result.totalRows.toLocaleString()}</div>
                <div>Products:</div>
                <div className="font-medium">{result.productCount.toLocaleString()}</div>
                <div>Variants:</div>
                <div className="font-medium">{result.variantCount.toLocaleString()}</div>
              </div>
            </Alert>
          ) : (
            <Alert type="error" title="CSV Validation Failed">
              The CSV has errors that need to be fixed before proceeding.
            </Alert>
          )}

          {result.errors.length > 0 && (
            <div className="bg-red-50 rounded-lg p-4">
              <h4 className="font-medium text-red-800 mb-2">
                Errors ({result.errors.length})
              </h4>
              <ul className="text-sm text-red-700 space-y-1 max-h-40 overflow-y-auto">
                {result.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>
                    Row {err.row}: {err.field} - {err.message}
                  </li>
                ))}
                {result.errors.length > 10 && (
                  <li className="text-red-600 font-medium">
                    ... and {result.errors.length - 10} more errors
                  </li>
                )}
              </ul>
            </div>
          )}

          {result.warnings.length > 0 && (
            <div className="bg-amber-50 rounded-lg p-4">
              <h4 className="font-medium text-amber-800 mb-2">
                Warnings ({result.warnings.length})
              </h4>
              <ul className="text-sm text-amber-700 space-y-1 max-h-40 overflow-y-auto">
                {result.warnings.slice(0, 5).map((warn, i) => (
                  <li key={i}>
                    Row {warn.row}: {warn.field} - {warn.message}
                  </li>
                ))}
                {result.warnings.length > 5 && (
                  <li className="text-amber-600 font-medium">
                    ... and {result.warnings.length - 5} more warnings
                  </li>
                )}
              </ul>
            </div>
          )}

          {result.valid && result.products.length > 0 && (
            <div className="bg-slate-50 rounded-lg p-4">
              <h4 className="font-medium text-slate-800 mb-2">Product Preview</h4>
              <div className="text-sm space-y-2 max-h-60 overflow-y-auto">
                {result.products.slice(0, 5).map((product, i) => (
                  <div key={i} className="flex justify-between items-center py-1 border-b border-slate-200 last:border-0">
                    <span className="font-medium">{product.title}</span>
                    <span className="text-slate-500">
                      {product.variants.length} variant{product.variants.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
                {result.products.length > 5 && (
                  <div className="text-slate-600 text-center pt-2">
                    ... and {result.products.length - 5} more products
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
