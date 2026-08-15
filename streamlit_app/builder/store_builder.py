"""
Store Builder - Orchestrates the entire store build process
"""
from dataclasses import dataclass, field
from typing import List, Dict, Any, Optional, Callable
import re

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from shopify.client import ShopifyClient
from builder.apply_engine import ApplyEngine, ApplyStatus


@dataclass
class BuildStep:
    """A step in the build process"""
    name: str
    status: str = "pending"  # pending, running, completed, failed, skipped
    message: str = ""
    details: Dict[str, Any] = field(default_factory=dict)


@dataclass
class BuildSummary:
    """Summary of the build results"""
    products_created: int = 0
    products_updated: int = 0
    products_failed: int = 0
    collections_created: int = 0
    collections_failed: int = 0
    pages_created: int = 0
    pages_failed: int = 0
    seo_optimized: int = 0
    manual_actions_required: List[str] = field(default_factory=list)


@dataclass
class BuildConfig:
    """Configuration for the store build"""
    shop_domain: str
    access_token: str
    target_market: str = "United States"
    currency: str = "USD"
    business_name: str = ""
    business_description: str = ""
    business_email: str = ""
    shipping_countries: str = ""
    processing_time: str = "3-5 business days"
    estimated_delivery: str = "5-10 business days"
    return_period_days: int = 30
    refund_period_days: int = 14
    return_conditions: str = "Items must be unused and in original packaging"


@dataclass 
class ParsedProduct:
    """A product parsed from CSV"""
    handle: str
    title: str
    description_html: str = ""
    vendor: str = ""
    product_type: str = ""
    tags: List[str] = field(default_factory=list)
    published: bool = True
    variants: List[Dict[str, Any]] = field(default_factory=list)
    images: List[Dict[str, Any]] = field(default_factory=list)
    seo_title: str = ""
    seo_description: str = ""


class StoreBuilder:
    """
    Main store builder that orchestrates the entire build process.
    """
    
    def __init__(self, config: BuildConfig, progress_callback: Optional[Callable] = None):
        self.config = config
        self.client = ShopifyClient(config.shop_domain, config.access_token)
        self.apply_engine = ApplyEngine(self.client)
        self.progress_callback = progress_callback
        
        self.steps: List[BuildStep] = []
        self.summary = BuildSummary()
        self.product_id_map: Dict[str, str] = {}  # handle -> shopify_id
        self.collection_id_map: Dict[str, str] = {}  # handle -> shopify_id
        self.errors: List[str] = []
    
    def _add_step(self, name: str) -> BuildStep:
        """Add a new build step"""
        step = BuildStep(name=name)
        self.steps.append(step)
        return step
    
    def _update_step(self, step: BuildStep, status: str, message: str = "", details: Dict = None):
        """Update a build step"""
        step.status = status
        step.message = message
        if details:
            step.details = details
        if self.progress_callback:
            self.progress_callback(self.steps, self.summary)
    
    def _generate_handle(self, title: str) -> str:
        """Generate a URL-friendly handle from title"""
        handle = title.lower()
        handle = re.sub(r'[^a-z0-9]+', '-', handle)
        handle = handle.strip('-')
        return handle[:250]
    
    def build(self, products: List[ParsedProduct]) -> Dict[str, Any]:
        """
        Run the complete store build process.
        
        Args:
            products: List of parsed products from CSV
            
        Returns:
            Dict with success status, steps, summary, and errors
        """
        try:
            # Step 1: Analyze catalog
            analyze_step = self._add_step("Analyzing catalog")
            self._update_step(analyze_step, "running")
            
            collections = self._analyze_catalog(products)
            
            self._update_step(
                analyze_step, "completed",
                f"Found {len(collections)} collections from {len(products)} products"
            )
            
            # Step 2: Process products
            products_step = self._add_step("Processing products")
            self._update_step(products_step, "running")
            
            for product in products:
                result = self._process_product(product)
                if result.get("created"):
                    self.summary.products_created += 1
                elif result.get("updated"):
                    self.summary.products_updated += 1
                elif result.get("failed"):
                    self.summary.products_failed += 1
                    if result.get("error"):
                        self.errors.append(f"Product '{product.title}': {result['error']}")
            
            self._update_step(
                products_step, "completed",
                f"Created: {self.summary.products_created}, Updated: {self.summary.products_updated}, Failed: {self.summary.products_failed}"
            )
            
            # Step 3: Create collections
            collections_step = self._add_step("Creating collections")
            self._update_step(collections_step, "running")
            
            for collection in collections:
                result = self._process_collection(collection)
                if result.get("created"):
                    self.summary.collections_created += 1
                elif result.get("failed"):
                    self.summary.collections_failed += 1
                    if result.get("error"):
                        self.errors.append(f"Collection '{collection['title']}': {result['error']}")
            
            self._update_step(
                collections_step, "completed",
                f"Created: {self.summary.collections_created}, Failed: {self.summary.collections_failed}"
            )
            
            # Step 4: Create pages
            pages_step = self._add_step("Creating pages")
            self._update_step(pages_step, "running")
            
            page_types = ["about", "contact", "faq", "shipping", "returns"]
            for page_type in page_types:
                result = self._process_page(page_type)
                if result.get("created") or result.get("updated"):
                    self.summary.pages_created += 1
                elif result.get("failed"):
                    self.summary.pages_failed += 1
                    if result.get("error"):
                        self.errors.append(f"Page '{page_type}': {result['error']}")
            
            self._update_step(
                pages_step, "completed",
                f"Created: {self.summary.pages_created}, Failed: {self.summary.pages_failed}"
            )
            
            # Step 5: Navigation
            nav_step = self._add_step("Setting up navigation")
            self._update_step(nav_step, "running")
            
            self.summary.manual_actions_required.append(
                "Navigation menus may need manual configuration in Shopify Admin > Online Store > Navigation"
            )
            
            self._update_step(nav_step, "completed", "Navigation structure prepared")
            
            # Step 6: Theme/Homepage
            theme_step = self._add_step("Homepage configuration")
            self._update_step(theme_step, "running")
            
            self.summary.manual_actions_required.append(
                "Homepage content requires theme customization in Shopify Admin > Online Store > Themes > Customize"
            )
            
            self._update_step(theme_step, "completed", "Theme modification requires manual action")
            
            # Step 7: Policies
            policies_step = self._add_step("Store policies")
            self._update_step(policies_step, "running")
            
            self.summary.manual_actions_required.append(
                "Legal policies (Privacy, Terms, Refund) require configuration in Shopify Admin > Settings > Policies"
            )
            
            self._update_step(policies_step, "completed", "Policy pages created")
            
            # Determine success
            success = (
                self.summary.products_failed == 0 and
                self.summary.collections_failed == 0 and
                self.summary.pages_failed == 0
            )
            
            return {
                "success": success,
                "steps": self.steps,
                "summary": self.summary,
                "errors": self.errors,
                "apply_log": self.apply_engine.get_log_entries()
            }
            
        except Exception as e:
            self.errors.append(str(e))
            return {
                "success": False,
                "steps": self.steps,
                "summary": self.summary,
                "errors": self.errors,
                "apply_log": self.apply_engine.get_log_entries()
            }
    
    def _analyze_catalog(self, products: List[ParsedProduct]) -> List[Dict[str, Any]]:
        """Analyze catalog and suggest collections based on product types"""
        product_types = {}
        
        for product in products:
            if product.product_type:
                if product.product_type not in product_types:
                    product_types[product.product_type] = []
                product_types[product.product_type].append(product.handle)
        
        collections = []
        for product_type, handles in list(product_types.items())[:10]:  # Max 10 collections
            collections.append({
                "title": product_type,
                "handle": self._generate_handle(product_type),
                "description": f"Browse our {product_type.lower()} collection",
                "product_handles": handles,
                "rule_column": "PRODUCT_TYPE",
                "rule_condition": product_type,
            })
        
        return collections
    
    def _process_product(self, product: ParsedProduct) -> Dict[str, Any]:
        """Process a single product - create or update"""
        try:
            # Check if product exists
            existing_id = self.apply_engine.find_product_by_handle(product.handle)
            
            product_input = {
                "title": product.title,
                "descriptionHtml": product.description_html,
                "handle": product.handle,
                "vendor": product.vendor,
                "productType": product.product_type,
                "tags": product.tags,
                "status": "ACTIVE" if product.published else "DRAFT",
            }
            
            if product.seo_title or product.seo_description:
                product_input["seo"] = {
                    "title": product.seo_title,
                    "description": product.seo_description,
                }
            
            if existing_id:
                # Update existing
                result = self.apply_engine.apply_product_update(existing_id, product_input)
                if result.success and result.verified:
                    self.product_id_map[product.handle] = existing_id
                    return {"updated": True}
                else:
                    return {"failed": True, "error": ", ".join(result.errors or [])}
            else:
                # Create new
                result = self.apply_engine.apply_product_create(product_input)
                if result.success and result.verified and result.shopify_id:
                    self.product_id_map[product.handle] = result.shopify_id
                    return {"created": True}
                else:
                    return {"failed": True, "error": ", ".join(result.errors or [])}
                    
        except Exception as e:
            return {"failed": True, "error": str(e)}
    
    def _process_collection(self, collection: Dict[str, Any]) -> Dict[str, Any]:
        """Process a single collection"""
        try:
            # Check if collection exists
            existing_id = self.apply_engine.find_collection_by_handle(collection["handle"])
            
            if existing_id:
                self.collection_id_map[collection["handle"]] = existing_id
                
                # Add products to existing collection
                product_ids = [
                    self.product_id_map[h] 
                    for h in collection.get("product_handles", [])
                    if h in self.product_id_map
                ]
                
                if product_ids:
                    self.apply_engine.apply_collection_add_products(existing_id, product_ids)
                
                return {"existed": True}
            
            collection_input = {
                "title": collection["title"],
                "descriptionHtml": f"<p>{collection.get('description', '')}</p>",
                "handle": collection["handle"],
            }
            
            # Add smart collection rules if available
            if collection.get("rule_column") and collection.get("rule_condition"):
                collection_input["ruleSet"] = {
                    "appliedDisjunctively": False,
                    "rules": [{
                        "column": collection["rule_column"],
                        "relation": "EQUALS",
                        "condition": collection["rule_condition"],
                    }]
                }
            
            result = self.apply_engine.apply_collection_create(collection_input)
            
            if result.success and result.verified and result.shopify_id:
                self.collection_id_map[collection["handle"]] = result.shopify_id
                
                # Add products for manual collections
                if "ruleSet" not in collection_input:
                    product_ids = [
                        self.product_id_map[h]
                        for h in collection.get("product_handles", [])
                        if h in self.product_id_map
                    ]
                    
                    if product_ids:
                        self.apply_engine.apply_collection_add_products(result.shopify_id, product_ids)
                
                return {"created": True}
            else:
                return {"failed": True, "error": ", ".join(result.errors or [])}
                
        except Exception as e:
            return {"failed": True, "error": str(e)}
    
    def _process_page(self, page_type: str) -> Dict[str, Any]:
        """Process a page - create or update"""
        try:
            handle = "returns-refunds" if page_type == "returns" else page_type
            
            # Check if page exists
            existing_id = self.apply_engine.find_page_by_handle(handle)
            
            # Generate content
            content = self._generate_page_content(page_type)
            
            page_input = {
                "title": content["title"],
                "body": content["body"],
                "handle": handle,
                "isPublished": True,
            }
            
            if existing_id:
                result = self.apply_engine.apply_page_update(existing_id, page_input)
                return {"updated": True} if result.success else {"failed": True, "error": ", ".join(result.errors or [])}
            else:
                result = self.apply_engine.apply_page_create(page_input)
                return {"created": True} if result.success else {"failed": True, "error": ", ".join(result.errors or [])}
                
        except Exception as e:
            return {"failed": True, "error": str(e)}
    
    def _generate_page_content(self, page_type: str) -> Dict[str, str]:
        """Generate page content based on type"""
        config = self.config
        
        pages = {
            "about": {
                "title": "About Us",
                "body": f"""<h1>About {config.business_name or 'Our Store'}</h1>
<p>Welcome to {config.business_name or 'our store'}. We are dedicated to serving customers in {config.target_market}.</p>
{f'<p>{config.business_description}</p>' if config.business_description else ''}
<p>Thank you for choosing us for your shopping needs.</p>"""
            },
            "contact": {
                "title": "Contact Us",
                "body": f"""<h1>Contact Us</h1>
<p>We'd love to hear from you! Please reach out with any questions about your order or our products.</p>
{f'<p>Email: {config.business_email}</p>' if config.business_email else ''}
<p>We aim to respond within 24-48 business hours.</p>"""
            },
            "faq": {
                "title": "Frequently Asked Questions",
                "body": f"""<h1>FAQ</h1>
<h2>Shipping</h2>
<p><strong>How long does shipping take?</strong></p>
<p>Processing: {config.processing_time}. Delivery: {config.estimated_delivery}.</p>

<h2>Returns</h2>
<p><strong>What is your return policy?</strong></p>
<p>Returns accepted within {config.return_period_days} days. {config.return_conditions}</p>

<h2>Payment</h2>
<p><strong>What payment methods do you accept?</strong></p>
<p>We accept all major credit cards and PayPal.</p>"""
            },
            "shipping": {
                "title": "Shipping Policy",
                "body": f"""<h1>Shipping Policy</h1>
<p><strong>Processing Time:</strong> {config.processing_time}</p>
<p><strong>Estimated Delivery:</strong> {config.estimated_delivery}</p>
<p><strong>Shipping Destinations:</strong> {config.shipping_countries or config.target_market}</p>
<p>All orders include tracking information once shipped.</p>"""
            },
            "returns": {
                "title": "Returns & Refunds",
                "body": f"""<h1>Returns & Refunds Policy</h1>
<p><strong>Return Period:</strong> {config.return_period_days} days from delivery</p>
<p><strong>Refund Processing:</strong> {config.refund_period_days} days after we receive your return</p>
<p><strong>Conditions:</strong> {config.return_conditions}</p>
<h2>How to Return</h2>
<ol>
<li>Contact us to initiate a return</li>
<li>Pack items securely in original packaging</li>
<li>Ship to our returns address</li>
<li>Refund processed upon receipt and inspection</li>
</ol>"""
            }
        }
        
        return pages.get(page_type, {"title": "Page", "body": "<p>Content coming soon.</p>"})
