"""
Shopify API Client with GraphQL support
"""
import requests
from typing import Dict, Any, Optional, List
from dataclasses import dataclass

DEFAULT_API_VERSION = "2024-01"


@dataclass
class ShopifyResponse:
    """Response from Shopify API"""
    success: bool
    data: Optional[Dict[str, Any]] = None
    errors: Optional[List[str]] = None
    user_errors: Optional[List[Dict[str, Any]]] = None


class ShopifyClient:
    """Client for Shopify Admin API (GraphQL)"""
    
    def __init__(self, shop_domain: str, access_token: str, api_version: str = DEFAULT_API_VERSION):
        # Clean domain
        self.shop_domain = shop_domain.replace("https://", "").replace("http://", "").rstrip("/")
        self.access_token = access_token
        self.api_version = api_version
        self.graphql_url = f"https://{self.shop_domain}/admin/api/{api_version}/graphql.json"
        
    def _get_headers(self) -> Dict[str, str]:
        return {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": self.access_token,
        }
    
    def graphql(self, query: str, variables: Optional[Dict[str, Any]] = None) -> ShopifyResponse:
        """Execute a GraphQL query/mutation"""
        try:
            payload = {"query": query}
            if variables:
                payload["variables"] = variables
                
            response = requests.post(
                self.graphql_url,
                json=payload,
                headers=self._get_headers(),
                timeout=30
            )
            
            if response.status_code != 200:
                return ShopifyResponse(
                    success=False,
                    errors=[f"HTTP {response.status_code}: {response.text[:500]}"]
                )
            
            data = response.json()
            
            # Check for GraphQL errors
            if "errors" in data and data["errors"]:
                error_messages = [e.get("message", str(e)) for e in data["errors"]]
                return ShopifyResponse(
                    success=False,
                    errors=error_messages,
                    data=data.get("data")
                )
            
            return ShopifyResponse(
                success=True,
                data=data.get("data")
            )
            
        except requests.exceptions.RequestException as e:
            return ShopifyResponse(
                success=False,
                errors=[f"Network error: {str(e)}"]
            )
        except Exception as e:
            return ShopifyResponse(
                success=False,
                errors=[f"Error: {str(e)}"]
            )
    
    @staticmethod
    def extract_user_errors(data: Dict[str, Any], mutation_name: str) -> List[Dict[str, Any]]:
        """Extract userErrors from a mutation response"""
        if not data:
            return []
        mutation_data = data.get(mutation_name, {})
        if not mutation_data:
            return []
        return mutation_data.get("userErrors", [])
    
    @staticmethod
    def has_user_errors(data: Dict[str, Any], mutation_name: str) -> bool:
        """Check if mutation has userErrors"""
        errors = ShopifyClient.extract_user_errors(data, mutation_name)
        return len(errors) > 0


# GraphQL Queries
SHOP_QUERY = """
query ShopInfo {
  shop {
    id
    name
    email
    myshopifyDomain
    primaryDomain {
      url
    }
    currencyCode
    plan {
      displayName
    }
  }
}
"""

PRODUCTS_COUNT_QUERY = """
query ProductsCount {
  productsCount {
    count
  }
}
"""

PRODUCTS_QUERY = """
query Products($first: Int!, $after: String) {
  products(first: $first, after: $after) {
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      node {
        id
        title
        handle
        descriptionHtml
        vendor
        productType
        tags
        status
        variants(first: 100) {
          edges {
            node {
              id
              title
              sku
              price
              compareAtPrice
              inventoryQuantity
            }
          }
        }
        images(first: 10) {
          edges {
            node {
              id
              url
              altText
            }
          }
        }
      }
    }
  }
}
"""

PRODUCT_BY_HANDLE_QUERY = """
query ProductByHandle($handle: String!) {
  productByHandle(handle: $handle) {
    id
    title
    handle
    status
  }
}
"""

PRODUCT_BY_ID_QUERY = """
query ProductById($id: ID!) {
  product(id: $id) {
    id
    title
    handle
    descriptionHtml
    status
    variants(first: 100) {
      edges {
        node {
          id
          sku
          price
        }
      }
    }
  }
}
"""

COLLECTION_BY_HANDLE_QUERY = """
query CollectionByHandle($handle: String!) {
  collectionByHandle(handle: $handle) {
    id
    title
    handle
  }
}
"""

COLLECTION_BY_ID_QUERY = """
query CollectionById($id: ID!) {
  collection(id: $id) {
    id
    title
    handle
    productsCount {
      count
    }
  }
}
"""

PAGE_BY_HANDLE_QUERY = """
query PageByHandle($handle: String!) {
  pageByHandle(handle: $handle) {
    id
    title
    handle
    isPublished
  }
}
"""

PAGE_BY_ID_QUERY = """
query PageById($id: ID!) {
  page(id: $id) {
    id
    title
    handle
    body
    isPublished
  }
}
"""

# GraphQL Mutations
PRODUCT_CREATE_MUTATION = """
mutation ProductCreate($input: ProductInput!) {
  productCreate(input: $input) {
    product {
      id
      title
      handle
      status
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""

PRODUCT_UPDATE_MUTATION = """
mutation ProductUpdate($input: ProductInput!) {
  productUpdate(input: $input) {
    product {
      id
      title
      handle
      status
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""

COLLECTION_CREATE_MUTATION = """
mutation CollectionCreate($input: CollectionInput!) {
  collectionCreate(input: $input) {
    collection {
      id
      title
      handle
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""

COLLECTION_ADD_PRODUCTS_MUTATION = """
mutation CollectionAddProducts($id: ID!, $productIds: [ID!]!) {
  collectionAddProducts(id: $id, productIds: $productIds) {
    collection {
      id
      productsCount {
        count
      }
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""

PAGE_CREATE_MUTATION = """
mutation PageCreate($page: PageCreateInput!) {
  pageCreate(page: $page) {
    page {
      id
      title
      handle
      isPublished
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""

PAGE_UPDATE_MUTATION = """
mutation PageUpdate($id: ID!, $page: PageUpdateInput!) {
  pageUpdate(id: $id, page: $page) {
    page {
      id
      title
      handle
      isPublished
    }
    userErrors {
      field
      message
      code
    }
  }
}
"""
