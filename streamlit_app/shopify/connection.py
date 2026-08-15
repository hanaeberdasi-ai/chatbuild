"""
Shopify connection testing and validation
"""
from dataclasses import dataclass
from typing import Optional, Dict
from .client import (
    ShopifyClient,
    SHOP_QUERY,
    PRODUCTS_COUNT_QUERY,
    PRODUCTS_QUERY,
)


@dataclass
class ConnectionTestResult:
    """Result of testing Shopify connection"""
    connected: bool
    shop_name: Optional[str] = None
    shop_domain: Optional[str] = None
    currency: Optional[str] = None
    product_count: Optional[int] = None
    read_access: bool = False
    write_access: bool = False
    permissions: Optional[Dict[str, bool]] = None
    errors: Optional[list] = None


def test_connection(client: ShopifyClient) -> ConnectionTestResult:
    """
    Test Shopify connection and verify permissions.
    
    Returns a ConnectionTestResult with details about what's available.
    """
    result = ConnectionTestResult(
        connected=False,
        permissions={
            "products": False,
            "collections": False,
            "pages": False,
        },
        errors=[]
    )
    
    # Test basic connection with shop query
    shop_response = client.graphql(SHOP_QUERY)
    
    if not shop_response.success:
        result.errors = shop_response.errors or ["Connection failed"]
        return result
    
    if not shop_response.data or "shop" not in shop_response.data:
        result.errors = ["Could not retrieve shop information"]
        return result
    
    # Connection successful
    result.connected = True
    result.read_access = True
    
    shop_data = shop_response.data["shop"]
    result.shop_name = shop_data.get("name")
    result.shop_domain = shop_data.get("myshopifyDomain")
    result.currency = shop_data.get("currencyCode", "USD")
    
    # Test products count
    count_response = client.graphql(PRODUCTS_COUNT_QUERY)
    if count_response.success and count_response.data:
        products_count = count_response.data.get("productsCount", {})
        result.product_count = products_count.get("count", 0)
        result.permissions["products"] = True
    
    # Test products read
    products_response = client.graphql(PRODUCTS_QUERY, {"first": 1})
    if products_response.success:
        result.permissions["products"] = True
    
    # Test write access by attempting a mutation that will fail gracefully
    # We try to update a non-existent product - if we get a userError about
    # "product not found", we have write access. If we get "access denied", we don't.
    write_test_query = """
    mutation WriteTest {
      productUpdate(input: { id: "gid://shopify/Product/0" }) {
        product { id }
        userErrors { field message code }
      }
    }
    """
    
    write_response = client.graphql(write_test_query)
    
    if write_response.success:
        # If we get userErrors about "not found", we have write access
        # If we get GraphQL errors about access, we don't
        result.write_access = True
    elif write_response.errors:
        # Check if it's an access denied error
        error_text = " ".join(write_response.errors).lower()
        if "access denied" in error_text or "permission" in error_text:
            result.write_access = False
        else:
            # Other errors might mean we have access but something else went wrong
            result.write_access = True
    
    return result


def format_connection_result(result: ConnectionTestResult) -> str:
    """Format connection test result as readable text"""
    if not result.connected:
        errors = "\n".join(result.errors) if result.errors else "Unknown error"
        return f"❌ Connection Failed\n\nErrors:\n{errors}"
    
    lines = [
        f"🟢 Connected",
        f"",
        f"**Shop:** {result.shop_name or 'Unknown'}",
        f"**Domain:** {result.shop_domain or 'Unknown'}",
        f"**Currency:** {result.currency or 'Unknown'}",
        f"**Products:** {result.product_count:,}" if result.product_count else "**Products:** Unknown",
        f"",
        f"**Write Access:** {'🟢 Available' if result.write_access else '🔴 Not Available'}",
    ]
    
    if not result.write_access:
        lines.extend([
            "",
            "⚠️ **WRITE ACCESS NOT AVAILABLE**",
            "",
            "The application can read your store but cannot modify it.",
            "",
            "Required Shopify permissions:",
            "- write_products",
            "- write_content", 
            "- write_themes",
            "",
            "Please use a token with write permissions.",
        ])
    
    return "\n".join(lines)
