"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Card, { CardHeader } from "@/components/ui/Card";

export interface BusinessInfo {
  name: string;
  description?: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface ShippingInfo {
  countries: string;
  processingTime: string;
  estimatedDelivery: string;
  freeShippingThreshold?: number;
  trackingAvailable: boolean;
}

export interface ReturnInfo {
  returnPeriodDays: number;
  refundPeriodDays: number;
  returnConditions: string;
}

interface BusinessInfoFormProps {
  initialBusinessName?: string;
  initialCurrency?: string;
  onSubmit: (data: {
    targetMarket: string;
    currency: string;
    businessInfo: BusinessInfo;
    shippingInfo: ShippingInfo;
    returnInfo: ReturnInfo;
  }) => void;
}

export default function BusinessInfoForm({
  initialBusinessName = "",
  initialCurrency = "USD",
  onSubmit,
}: BusinessInfoFormProps) {
  const [targetMarket, setTargetMarket] = useState("United States");
  const [currency, setCurrency] = useState(initialCurrency);

  const [businessInfo, setBusinessInfo] = useState<BusinessInfo>({
    name: initialBusinessName,
    description: "",
    email: "",
    phone: "",
    address: "",
  });

  const [shippingInfo, setShippingInfo] = useState<ShippingInfo>({
    countries: "United States",
    processingTime: "3-5 business days",
    estimatedDelivery: "5-10 business days",
    freeShippingThreshold: undefined,
    trackingAvailable: true,
  });

  const [returnInfo, setReturnInfo] = useState<ReturnInfo>({
    returnPeriodDays: 30,
    refundPeriodDays: 14,
    returnConditions: "Items must be unused and in original packaging",
  });

  const handleSubmit = () => {
    onSubmit({
      targetMarket,
      currency,
      businessInfo,
      shippingInfo,
      returnInfo,
    });
  };

  return (
    <div className="space-y-6">
      {/* Target Market */}
      <Card>
        <CardHeader
          title="Target Market"
          subtitle="Where will you be selling?"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Target Market
            </label>
            <select
              value={targetMarket}
              onChange={(e) => setTargetMarket(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
            >
              <option value="United States">United States</option>
              <option value="Canada">Canada</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="Australia">Australia</option>
              <option value="Germany">Germany</option>
              <option value="France">France</option>
              <option value="Global">Global</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
            >
              <option value="USD">USD - US Dollar</option>
              <option value="CAD">CAD - Canadian Dollar</option>
              <option value="GBP">GBP - British Pound</option>
              <option value="EUR">EUR - Euro</option>
              <option value="AUD">AUD - Australian Dollar</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Business Information */}
      <Card>
        <CardHeader
          title="Business Information"
          subtitle="Tell us about your business"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          }
        />

        <div className="space-y-4">
          <Input
            label="Business Name"
            value={businessInfo.name}
            onChange={(e) => setBusinessInfo({ ...businessInfo, name: e.target.value })}
            placeholder="Your Store Name"
          />

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Business Description
            </label>
            <textarea
              value={businessInfo.description}
              onChange={(e) => setBusinessInfo({ ...businessInfo, description: e.target.value })}
              placeholder="Brief description of your business..."
              rows={3}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Contact Email"
              type="email"
              value={businessInfo.email}
              onChange={(e) => setBusinessInfo({ ...businessInfo, email: e.target.value })}
              placeholder="support@example.com"
            />

            <Input
              label="Contact Phone (optional)"
              value={businessInfo.phone}
              onChange={(e) => setBusinessInfo({ ...businessInfo, phone: e.target.value })}
              placeholder="+1 (555) 123-4567"
            />
          </div>
        </div>
      </Card>

      {/* Shipping Information */}
      <Card>
        <CardHeader
          title="Shipping Information"
          subtitle="Configure your shipping policy"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
            </svg>
          }
        />

        <div className="space-y-4">
          <Input
            label="Shipping Countries"
            value={shippingInfo.countries}
            onChange={(e) => setShippingInfo({ ...shippingInfo, countries: e.target.value })}
            placeholder="United States, Canada"
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Processing Time"
              value={shippingInfo.processingTime}
              onChange={(e) => setShippingInfo({ ...shippingInfo, processingTime: e.target.value })}
              placeholder="3-5 business days"
            />

            <Input
              label="Estimated Delivery"
              value={shippingInfo.estimatedDelivery}
              onChange={(e) => setShippingInfo({ ...shippingInfo, estimatedDelivery: e.target.value })}
              placeholder="5-10 business days"
            />
          </div>

          <Input
            label="Free Shipping Threshold (optional)"
            type="number"
            value={shippingInfo.freeShippingThreshold || ""}
            onChange={(e) => setShippingInfo({
              ...shippingInfo,
              freeShippingThreshold: e.target.value ? parseFloat(e.target.value) : undefined,
            })}
            placeholder="50.00"
            helperText={`Orders over this amount get free shipping (${currency})`}
          />

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={shippingInfo.trackingAvailable}
              onChange={(e) => setShippingInfo({ ...shippingInfo, trackingAvailable: e.target.checked })}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Tracking available for all shipments</span>
          </label>
        </div>
      </Card>

      {/* Return Policy */}
      <Card>
        <CardHeader
          title="Return & Refund Policy"
          subtitle="Configure your return policy"
          icon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          }
        />

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Return Period (days)"
              type="number"
              value={returnInfo.returnPeriodDays}
              onChange={(e) => setReturnInfo({ ...returnInfo, returnPeriodDays: parseInt(e.target.value) || 30 })}
            />

            <Input
              label="Refund Processing (days)"
              type="number"
              value={returnInfo.refundPeriodDays}
              onChange={(e) => setReturnInfo({ ...returnInfo, refundPeriodDays: parseInt(e.target.value) || 14 })}
              helperText="Days after receiving return"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Return Conditions
            </label>
            <textarea
              value={returnInfo.returnConditions}
              onChange={(e) => setReturnInfo({ ...returnInfo, returnConditions: e.target.value })}
              placeholder="Items must be unused and in original packaging"
              rows={2}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500"
            />
          </div>
        </div>
      </Card>

      <Button onClick={handleSubmit} size="lg" className="w-full">
        Continue to Build
      </Button>
    </div>
  );
}
