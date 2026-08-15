import { ShopifyConfig, ShopifyApiResponse, ShopifyGraphQLError } from "./types";

const DEFAULT_API_VERSION = "2024-01";

export class ShopifyClient {
  private shopDomain: string;
  private accessToken: string;
  private apiVersion: string;

  constructor(config: ShopifyConfig) {
    this.shopDomain = config.shopDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
    this.accessToken = config.accessToken;
    this.apiVersion = config.apiVersion || DEFAULT_API_VERSION;
  }

  private getGraphQLEndpoint(): string {
    return `https://${this.shopDomain}/admin/api/${this.apiVersion}/graphql.json`;
  }

  private getRestEndpoint(resource: string): string {
    return `https://${this.shopDomain}/admin/api/${this.apiVersion}/${resource}.json`;
  }

  async graphql<T = unknown>(
    query: string,
    variables?: Record<string, unknown>
  ): Promise<ShopifyApiResponse<T>> {
    const endpoint = this.getGraphQLEndpoint();

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": this.accessToken,
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          errors: [
            {
              message: `HTTP ${response.status}: ${response.statusText}. ${errorText}`,
            },
          ],
        };
      }

      const json = await response.json();
      return json as ShopifyApiResponse<T>;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return {
        errors: [
          {
            message: `Network error: ${errorMessage}`,
          },
        ],
      };
    }
  }

  async rest<T = unknown>(
    resource: string,
    method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
    body?: unknown
  ): Promise<{ data?: T; error?: string; status: number }> {
    const endpoint = this.getRestEndpoint(resource);

    try {
      const options: RequestInit = {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": this.accessToken,
        },
      };
      if (body) {
        options.body = JSON.stringify(body);
      }
      const response = await fetch(endpoint, options);

      if (!response.ok) {
        const errorText = await response.text();
        return {
          error: `HTTP ${response.status}: ${response.statusText}. ${errorText}`,
          status: response.status,
        };
      }

      const json = await response.json();
      return { data: json as T, status: response.status };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return {
        error: `Network error: ${errorMessage}`,
        status: 0,
      };
    }
  }

  // Check if response has GraphQL errors
  static hasErrors(response: ShopifyApiResponse): boolean {
    return !!(response.errors && response.errors.length > 0);
  }

  // Extract error messages from response
  static getErrorMessages(response: ShopifyApiResponse): string[] {
    if (!response.errors) return [];
    return response.errors.map((e: ShopifyGraphQLError) => e.message);
  }

  // Check for userErrors in mutation response
  static hasUserErrors(payload: Record<string, unknown> | undefined): boolean {
    if (!payload) return false;
    const keys = Object.keys(payload);
    for (const key of keys) {
      const value = payload[key] as Record<string, unknown> | undefined;
      if (value && Array.isArray(value.userErrors) && value.userErrors.length > 0) {
        return true;
      }
    }
    return false;
  }

  // Extract userErrors from mutation response
  static getUserErrors(payload: Record<string, unknown> | undefined): { field?: string[]; message: string }[] {
    if (!payload) return [];
    const errors: { field?: string[]; message: string }[] = [];
    const keys = Object.keys(payload);
    for (const key of keys) {
      const value = payload[key] as Record<string, unknown> | undefined;
      if (value && Array.isArray(value.userErrors)) {
        errors.push(...value.userErrors);
      }
    }
    return errors;
  }
}

export function createShopifyClient(config: ShopifyConfig): ShopifyClient {
  return new ShopifyClient(config);
}
