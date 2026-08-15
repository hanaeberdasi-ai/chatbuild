"""
Apply Engine - Handles writing to Shopify with verification

Every change goes through:
1. Validate input
2. Send mutation
3. Parse response
4. Detect errors
5. Re-fetch resource
6. Verify
7. Log
8. Return SUCCESS/FAILED
"""
from dataclasses import dataclass, field
from typing import Optional, Dict, Any, List
from datetime import datetime
from enum import Enum

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from shopify.client import (
    ShopifyClient,
    PRODUCT_CREATE_MUTATION,
    PRODUCT_UPDATE_MUTATION,
    PRODUCT_BY_ID_QUERY,
    PRODUCT_BY_HANDLE_QUERY,
    COLLECTION_CREATE_MUTATION,
    COLLECTION_ADD_PRODUCTS_MUTATION,
    COLLECTION_BY_ID_QUERY,
    COLLECTION_BY_HANDLE_QUERY,
    PAGE_CREATE_MUTATION,
    PAGE_UPDATE_MUTATION,
    PAGE_BY_ID_QUERY,
    PAGE_BY_HANDLE_QUERY,
)


class ApplyStatus(Enum):
    PENDING = "PENDING"
    APPLYING = "APPLYING"
    APPLIED = "APPLIED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"
    MANUAL_REVIEW = "MANUAL_REVIEW"


@dataclass
class ApplyResult:
    """Result of an apply operation"""
    success: bool
    status: ApplyStatus
    resource_type: str
    resource_id: Optional[str] = None
    shopify_id: Optional[str] = None
    errors: Optional[List[str]] = None
    user_errors: Optional[List[Dict[str, Any]]] = None
    verified: bool = False
    verification_details: Optional[Dict[str, Any]] = None


@dataclass
class ApplyLogEntry:
    """Log entry for apply operations"""
    id: str
    timestamp: str
    resource_type: str
    action: str
    status: ApplyStatus
    details: Dict[str, Any] = field(default_factory=dict)


class ApplyEngine:
    """
    Engine for applying changes to Shopify with verification.
    
    Every mutation is:
    1. Sent to Shopify
    2. Checked for GraphQL errors
    3. Checked for userErrors
    4. Re-fetched from Shopify
    5. Verified
    6. Logged
    """
    
    def __init__(self, client: ShopifyClient):
        self.client = client
        self.log_entries: List[ApplyLogEntry] = []
    
    def _log(self, entry_id: str, resource_type: str, action: str, 
             status: ApplyStatus, details: Dict[str, Any] = None):
        """Add a log entry"""
        self.log_entries.append(ApplyLogEntry(
            id=entry_id,
            timestamp=datetime.now().isoformat(),
            resource_type=resource_type,
            action=action,
            status=status,
            details=details or {}
        ))
    
    def get_log_entries(self) -> List[ApplyLogEntry]:
        """Get all log entries"""
        return self.log_entries.copy()
    
    def clear_log(self):
        """Clear log entries"""
        self.log_entries = []
    
    # ===== PRODUCT OPERATIONS =====
    
    def apply_product_create(self, product_input: Dict[str, Any]) -> ApplyResult:
        """
        Create a product in Shopify and verify it was created.
        
        Args:
            product_input: Dict with title, descriptionHtml, handle, vendor, 
                          productType, tags, status, seo
        """
        log_id = f"product-create-{product_input.get('handle', product_input.get('title', 'unknown'))}"
        
        self._log(log_id, "product", "create", ApplyStatus.APPLYING, 
                  {"title": product_input.get("title")})
        
        # Step 1: Send mutation
        response = self.client.graphql(PRODUCT_CREATE_MUTATION, {"input": product_input})
        
        # Step 2: Check for GraphQL errors
        if not response.success:
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                errors=response.errors,
                verified=False
            )
        
        # Step 3: Check for userErrors
        if not response.data:
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"error": "No data returned"})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                errors=["No data returned from Shopify"],
                verified=False
            )
        
        product_create = response.data.get("productCreate", {})
        user_errors = product_create.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"userErrors": user_errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        # Step 4: Check if product was created
        product = product_create.get("product")
        if not product or not product.get("id"):
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"error": "No product ID returned"})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                errors=["Product was not created - no ID returned"],
                verified=False
            )
        
        product_id = product["id"]
        
        # Step 5: Re-fetch and verify
        verify_response = self.client.graphql(PRODUCT_BY_ID_QUERY, {"id": product_id})
        
        if not verify_response.success or not verify_response.data:
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"error": "Verification failed - could not re-fetch"})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                shopify_id=product_id,
                errors=["Verification failed - could not re-fetch product"],
                verified=False
            )
        
        verified_product = verify_response.data.get("product")
        if not verified_product:
            self._log(log_id, "product", "create", ApplyStatus.FAILED,
                      {"error": "Verification failed - product not found"})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                shopify_id=product_id,
                errors=["Verification failed - product not found after creation"],
                verified=False
            )
        
        # Step 6: Verify data matches
        verification_details = {
            "title_matches": verified_product.get("title") == product_input.get("title"),
            "id_exists": bool(verified_product.get("id")),
            "handle_exists": bool(verified_product.get("handle")),
        }
        
        self._log(log_id, "product", "create", ApplyStatus.APPLIED,
                  {"shopify_id": product_id, "verification": verification_details})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="product",
            shopify_id=product_id,
            verified=True,
            verification_details=verification_details
        )
    
    def apply_product_update(self, product_id: str, product_input: Dict[str, Any]) -> ApplyResult:
        """Update a product in Shopify and verify the update."""
        log_id = f"product-update-{product_id}"
        
        # Add ID to input
        input_with_id = {**product_input, "id": product_id}
        
        self._log(log_id, "product", "update", ApplyStatus.APPLYING,
                  {"id": product_id, "title": product_input.get("title")})
        
        response = self.client.graphql(PRODUCT_UPDATE_MUTATION, {"input": input_with_id})
        
        if not response.success:
            self._log(log_id, "product", "update", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                resource_id=product_id,
                errors=response.errors,
                verified=False
            )
        
        if not response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                resource_id=product_id,
                errors=["No data returned"],
                verified=False
            )
        
        product_update = response.data.get("productUpdate", {})
        user_errors = product_update.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            self._log(log_id, "product", "update", ApplyStatus.FAILED,
                      {"userErrors": user_errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                resource_id=product_id,
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        # Verify
        verify_response = self.client.graphql(PRODUCT_BY_ID_QUERY, {"id": product_id})
        
        if not verify_response.success or not verify_response.data:
            self._log(log_id, "product", "update", ApplyStatus.FAILED,
                      {"error": "Verification failed"})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                resource_id=product_id,
                errors=["Verification failed"],
                verified=False
            )
        
        verified_product = verify_response.data.get("product")
        if not verified_product:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="product",
                resource_id=product_id,
                errors=["Product not found after update"],
                verified=False
            )
        
        verification_details = {
            "title_matches": verified_product.get("title") == product_input.get("title"),
            "id_exists": bool(verified_product.get("id")),
        }
        
        self._log(log_id, "product", "update", ApplyStatus.APPLIED,
                  {"shopify_id": product_id, "verification": verification_details})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="product",
            shopify_id=product_id,
            verified=True,
            verification_details=verification_details
        )
    
    def find_product_by_handle(self, handle: str) -> Optional[str]:
        """Find a product by handle and return its ID"""
        response = self.client.graphql(PRODUCT_BY_HANDLE_QUERY, {"handle": handle})
        if response.success and response.data:
            product = response.data.get("productByHandle")
            if product:
                return product.get("id")
        return None
    
    # ===== COLLECTION OPERATIONS =====
    
    def apply_collection_create(self, collection_input: Dict[str, Any]) -> ApplyResult:
        """Create a collection in Shopify and verify it was created."""
        log_id = f"collection-create-{collection_input.get('handle', collection_input.get('title', 'unknown'))}"
        
        self._log(log_id, "collection", "create", ApplyStatus.APPLYING,
                  {"title": collection_input.get("title")})
        
        response = self.client.graphql(COLLECTION_CREATE_MUTATION, {"input": collection_input})
        
        if not response.success:
            self._log(log_id, "collection", "create", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                errors=response.errors,
                verified=False
            )
        
        if not response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                errors=["No data returned"],
                verified=False
            )
        
        collection_create = response.data.get("collectionCreate", {})
        user_errors = collection_create.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            self._log(log_id, "collection", "create", ApplyStatus.FAILED,
                      {"userErrors": user_errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        collection = collection_create.get("collection")
        if not collection or not collection.get("id"):
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                errors=["Collection was not created - no ID returned"],
                verified=False
            )
        
        collection_id = collection["id"]
        
        # Verify
        verify_response = self.client.graphql(COLLECTION_BY_ID_QUERY, {"id": collection_id})
        
        if not verify_response.success or not verify_response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                shopify_id=collection_id,
                errors=["Verification failed"],
                verified=False
            )
        
        verified_collection = verify_response.data.get("collection")
        if not verified_collection:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                shopify_id=collection_id,
                errors=["Collection not found after creation"],
                verified=False
            )
        
        verification_details = {
            "title_matches": verified_collection.get("title") == collection_input.get("title"),
            "id_exists": bool(verified_collection.get("id")),
        }
        
        self._log(log_id, "collection", "create", ApplyStatus.APPLIED,
                  {"shopify_id": collection_id, "verification": verification_details})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="collection",
            shopify_id=collection_id,
            verified=True,
            verification_details=verification_details
        )
    
    def apply_collection_add_products(self, collection_id: str, product_ids: List[str]) -> ApplyResult:
        """Add products to a collection."""
        log_id = f"collection-add-products-{collection_id}"
        
        self._log(log_id, "collection", "add_products", ApplyStatus.APPLYING,
                  {"collection_id": collection_id, "product_count": len(product_ids)})
        
        response = self.client.graphql(
            COLLECTION_ADD_PRODUCTS_MUTATION,
            {"id": collection_id, "productIds": product_ids}
        )
        
        if not response.success:
            self._log(log_id, "collection", "add_products", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                resource_id=collection_id,
                errors=response.errors,
                verified=False
            )
        
        if not response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                resource_id=collection_id,
                errors=["No data returned"],
                verified=False
            )
        
        add_products = response.data.get("collectionAddProducts", {})
        user_errors = add_products.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="collection",
                resource_id=collection_id,
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        # Verify
        verify_response = self.client.graphql(COLLECTION_BY_ID_QUERY, {"id": collection_id})
        verified = verify_response.success and verify_response.data and verify_response.data.get("collection")
        
        self._log(log_id, "collection", "add_products", ApplyStatus.APPLIED,
                  {"collection_id": collection_id, "products_added": len(product_ids)})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="collection",
            shopify_id=collection_id,
            verified=verified,
            verification_details={"products_added": len(product_ids)}
        )
    
    def find_collection_by_handle(self, handle: str) -> Optional[str]:
        """Find a collection by handle and return its ID"""
        response = self.client.graphql(COLLECTION_BY_HANDLE_QUERY, {"handle": handle})
        if response.success and response.data:
            collection = response.data.get("collectionByHandle")
            if collection:
                return collection.get("id")
        return None
    
    # ===== PAGE OPERATIONS =====
    
    def apply_page_create(self, page_input: Dict[str, Any]) -> ApplyResult:
        """Create a page in Shopify and verify it was created."""
        log_id = f"page-create-{page_input.get('handle', page_input.get('title', 'unknown'))}"
        
        self._log(log_id, "page", "create", ApplyStatus.APPLYING,
                  {"title": page_input.get("title")})
        
        response = self.client.graphql(PAGE_CREATE_MUTATION, {"page": page_input})
        
        if not response.success:
            self._log(log_id, "page", "create", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                errors=response.errors,
                verified=False
            )
        
        if not response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                errors=["No data returned"],
                verified=False
            )
        
        page_create = response.data.get("pageCreate", {})
        user_errors = page_create.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            self._log(log_id, "page", "create", ApplyStatus.FAILED,
                      {"userErrors": user_errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        page = page_create.get("page")
        if not page or not page.get("id"):
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                errors=["Page was not created - no ID returned"],
                verified=False
            )
        
        page_id = page["id"]
        
        # Verify
        verify_response = self.client.graphql(PAGE_BY_ID_QUERY, {"id": page_id})
        
        if not verify_response.success or not verify_response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                shopify_id=page_id,
                errors=["Verification failed"],
                verified=False
            )
        
        verified_page = verify_response.data.get("page")
        if not verified_page:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                shopify_id=page_id,
                errors=["Page not found after creation"],
                verified=False
            )
        
        verification_details = {
            "title_matches": verified_page.get("title") == page_input.get("title"),
            "id_exists": bool(verified_page.get("id")),
            "is_published": verified_page.get("isPublished"),
        }
        
        self._log(log_id, "page", "create", ApplyStatus.APPLIED,
                  {"shopify_id": page_id, "verification": verification_details})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="page",
            shopify_id=page_id,
            verified=True,
            verification_details=verification_details
        )
    
    def apply_page_update(self, page_id: str, page_input: Dict[str, Any]) -> ApplyResult:
        """Update a page in Shopify and verify the update."""
        log_id = f"page-update-{page_id}"
        
        self._log(log_id, "page", "update", ApplyStatus.APPLYING,
                  {"id": page_id, "title": page_input.get("title")})
        
        response = self.client.graphql(PAGE_UPDATE_MUTATION, {"id": page_id, "page": page_input})
        
        if not response.success:
            self._log(log_id, "page", "update", ApplyStatus.FAILED,
                      {"errors": response.errors})
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                resource_id=page_id,
                errors=response.errors,
                verified=False
            )
        
        if not response.data:
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                resource_id=page_id,
                errors=["No data returned"],
                verified=False
            )
        
        page_update = response.data.get("pageUpdate", {})
        user_errors = page_update.get("userErrors", [])
        
        if user_errors:
            error_messages = [e.get("message", str(e)) for e in user_errors]
            return ApplyResult(
                success=False,
                status=ApplyStatus.FAILED,
                resource_type="page",
                resource_id=page_id,
                user_errors=user_errors,
                errors=error_messages,
                verified=False
            )
        
        # Verify
        verify_response = self.client.graphql(PAGE_BY_ID_QUERY, {"id": page_id})
        verified = verify_response.success and verify_response.data and verify_response.data.get("page")
        
        self._log(log_id, "page", "update", ApplyStatus.APPLIED,
                  {"shopify_id": page_id})
        
        return ApplyResult(
            success=True,
            status=ApplyStatus.APPLIED,
            resource_type="page",
            shopify_id=page_id,
            verified=verified
        )
    
    def find_page_by_handle(self, handle: str) -> Optional[str]:
        """Find a page by handle and return its ID"""
        response = self.client.graphql(PAGE_BY_HANDLE_QUERY, {"handle": handle})
        if response.success and response.data:
            page = response.data.get("pageByHandle")
            if page:
                return page.get("id")
        return None
