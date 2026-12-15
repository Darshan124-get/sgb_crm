# 🏛️ Enterprise Architectural Audit & Master Zoho Integration Blueprint

**Author:** Staff Principal Solutions Architect & Senior QA Lead  
**Branch:** `darshan_product_manager`  
**System:** SGB Agro CRM & Zoho Books API v3  
**Date:** November 24, 2026

---

## 1. Executive Summary & Top-Level Architecture

The **SGB Agro Billing Engine** connects the operational CRM pipeline to **Zoho Books** accounting. Based on your business model:
1. Sales creates leads/orders with advance bookings or walk-in inquiries.
2. The order arrives in **Pending Billing**.
3. The billing operator creates/verifies the **Zoho Customer (Contact)**.
4. The operator generates the official **Zoho Sales Order (SO)**.
5. In Zoho Books, when the bank statement or advance payment is confirmed, an advance receipt is recorded against the customer/order.
6. In CRM, the operator converts the Sales Order into a **Tax Invoice**. The invoice renders the attached payment receipt, shows the deducted advance, displays the remaining balance due, and locks in GST/Place of Supply.
7. Upon full payment via COD, Bank Transfer, or UPI, the invoice balance reaches **₹0.00** and status updates to **PAID**.

```mermaid
flowchart TD
    A["🛒 CRM Order Placed<br/>(Status: PENDING_SO)"] --> B["👤 Customer Validated<br/>(Phone 10-dig, PIN 6-dig, GSTIN)"]
    B --> C["📦 Sales Order Created<br/>(Status: SO_CREATED)"]
    C --> D["🏦 Bank Advance / Payment Recorded<br/>(Zoho / Customer Payments)"]
    D --> E["🧾 Invoice Generated<br/>(Status: BILLED / INVOICED)"]
    E --> F{"Balance Check"}
    F -->|"Balance > 0"| G["⏳ Status: PARTIALLY_PAID / UNPAID"]
    F -->|"Balance == 0"| H["✅ Status: FULLY_PAID"]
    G -->|"Webhook / Payment Ingested"| H
```

---

## 2. Industry-Grade Status Lifecycle Blueprint

Currently, the CRM uses a mix of generic labels (`draft`, `in_review`, `approved`, `billed`). For an enterprise-grade ERP/CRM, **every billing operator and manager must immediately know which stage of the order lifecycle a record is in**.

### A. Order Status Progression (Global Order Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Sales Entry
    DRAFT --> PENDING_BILLING: Sales Confirmed
    PENDING_BILLING --> CUSTOMER_LINKED: Zoho Contact Created/Found
    CUSTOMER_LINKED --> SO_CREATED: Sales Order Generated (SO-XXXXX)
    SO_CREATED --> INVOICE_GENERATED: Convert to Tax Invoice
    INVOICE_GENERATED --> PACKED: Warehouse Packing
    PACKED --> SHIPPED: Transporter / Post Dispatch
    SHIPPED --> DELIVERED: POD Confirmed
    INVOICE_GENERATED --> CANCELLED: Invoice Voided & Order Cancelled
```

| Order Status Code | UI Display Badge | Color / Badge Style | Business Meaning | Next Allowed Action |
| :--- | :--- | :--- | :--- | :--- |
| `draft` | **DRAFT** | Gray (`#f1f5f9` / `#475569`) | Order in draft creation by sales executive. | Submit for Billing |
| `pending_billing` | **PENDING BILLING** | Amber (`#fef3c7` / `#b45309`) | Ready for billing operator to process customer & SO. | Create Zoho Contact / SO |
| `so_created` | **SO CREATED** | Blue (`#dbeafe` / `#1d4ed8`) | Sales Order synced to Zoho Books (`SO-XXXXX`). | Convert to Invoice / Record Advance |
| `billed` | **INVOICED** | Purple (`#ede9fe` / `#6d28d9`) | Official Tax Invoice generated (`XXXX/2026-27`). | Send to Packing / Warehouse |
| `packed` | **PACKED** | Cyan (`#cffafe` / `#0e7490`) | Verified by packing team, shipping slip generated. | Handover to Dispatch |
| `shipped` | **SHIPPED** | Indigo (`#e0e7ff` / `#4338ca`) | With courier (VRL, India Post, ST Courier). | Delivery tracking |
| `delivered` | **DELIVERED** | Green (`#dcfce7` / `#15803d`) | Delivered to customer / POD received. | Reconcile COD / Archive |
| `cancelled` | **CANCELLED** | Red (`#fee2e2` / `#991b1b`) | Order rejected, SO cancelled or Invoice voided. | Closed |

---

### B. Invoice Status Progression (`invoices` table)

| Invoice Status | UI Badge | Condition |
| :--- | :--- | :--- |
| `draft` | **DRAFT INVOICE** (Yellow) | Invoice generated but kept in draft mode in Zoho. |
| `unpaid` | **DUE / UNPAID** (Orange) | Invoice finalized; 0 advance or payment applied (`balance_due == total_amount`). |
| `partially_paid`| **PARTIALLY PAID** (Blue) | Advance payment recorded, remaining COD/balance pending (`0 < balance_due < total_amount`). |
| `paid` | **PAID** (Green) | Balance due is ₹0.00. Automatic receipt stamped. |
| `overdue` | **OVERDUE** (Red) | Invoice past `due_date` with outstanding balance. |
| `void` / `cancelled`| **VOID** (Dark Gray) | Cancelled in CRM and voided in Zoho Books (`POST /invoices/{id}/status/void`). |

---

### C. Payment Status Progression (`payments` table)

| Payment Status | UI Badge | Meaning |
| :--- | :--- | :--- |
| `pending` | **NEEDS VERIFICATION** (Amber) | Sales agent uploaded payment slip / UTR; accountant must verify. |
| `verified` | **VERIFIED & SYNCED** (Green) | Verified in CRM and automatically pushed to Zoho Books `/customerpayments`. |
| `rejected` | **REJECTED** (Red) | Invalid UTR / duplicate transaction / bounced cheque. |

---

## 3. Security, Duplication, Rate Limiting & Error Handling Audit

### 🔒 1. Security Architecture
- **Secret Separation:** All sensitive tokens (`ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ORGANIZATION_ID`) reside strictly in `.env` and backend server memory; **zero Zoho tokens are ever exposed to frontend client bundles**.
- **Role-Based Access Control (RBAC):** Billing endpoints enforce JWT authentication (`authenticateToken`) and operator permissions (`isAdmin` / `isBillingManager`).
- **Database Sanitization:** All queries use parameterized SQL (`mysql2/promise` with `?` placeholders), preventing SQL injection vectors across customer search, items, and billing filters.

### 🛡️ 2. Synchronization & Duplication Defenses
- **Payment Deduplication:**
  - Added `zoho_payment_id` and `transaction_id` unique constraints in the `payments` table.
  - If a webhook or operator triggers a sync multiple times, the backend checks `SELECT payment_id FROM payments WHERE zoho_payment_id = ?` before inserting, ensuring **zero double-counting of revenue**.
- **Customer Deduplication:**
  - If Zoho returns error `Contact already exists`, the service immediately falls back to searching Zoho by phone and name, retrieving the existing `contact_id` and linking it rather than halting.
- **Invoice Number Sequencing:**
  - Pulls highest sequence from both Zoho Books API and local CRM sequence (`YYYY/2026-27`), preventing duplicate invoice number clashes.

### ⏱️ 3. Rate Limiting & Concurrency
- **Zoho Books API Quota:** Zoho Books allows **100 API calls per minute** per organization.
- **In-Memory Token Caching:** Token auto-refresh caches access tokens for 55 minutes with a 5-minute safety buffer, preventing excessive `/oauth/v2/token` calls.
- **CRM API Rate Limiting:** Configured `express-rate-limit` on `/api/` with `trust proxy: 1` handling 10,000 requests per 15-minute sliding window.
- **Batch Stock Sync Optimization:** The live stock sync (`syncLiveStockFromZoho`) uses paginated batches (up to 200 items/page) and fetches 253 items in just 2 API calls, utilizing only 2% of the rate limit.

### 🛑 4. Business Logic Integrity (Phase 4 & 5 Hardening)
- **Place of Supply Tax Guard:**
  - Karnataka intra-state (`KA`) strictly permits `CGST` + `SGST`.
  - Inter-state (all other 33 states/UTs) strictly permits `IGST`.
  - Frontend and backend block submissions with mismatched taxes before sending to Zoho Books.
- **Validation Guards:**
  - Mobile: Minimum 10 digits clean numeric.
  - Pincode: Strictly 6 digits (`/^[1-9][0-9]{5}$/`).
  - GSTIN: Strictly 15 characters matching Indian GST format for registered entities.

---

## 4. Final Deployment & Execution Roadmap

To bring the entire billing engine into 100% production harmony by end of day:

```mermaid
flowchart LR
    Step1["Step 1: Status Standardization<br/>(Align ENUMs & UI Badges)"] --> Step2["Step 2: Unified Order Journey Card<br/>(Shows Pending → SO → Inv → Paid)"]
    Step2 --> Step3["Step 3: End-to-End Test Cycle<br/>(Order #3779 Live Test)"]
    Step3 --> Step4["Step 4: Final Sign-off & Production Ready"]
```

### Action Items for Today:
1. **Status Alignment in Orders Table:**
   - Standardize `order_status` in `orders` table so that after SO creation, the status immediately switches from `pending_billing` to `so_created`, and upon invoice creation switches to `billed`.
2. **Unified Timeline Header in Workstation:**
   - On the Order Details modal, display a 4-step visual stepper:
     `[1. Pending] ➔ [2. SO Created: SO-XXXXX] ➔ [3. Invoiced: XXXX/2026-27] ➔ [4. Payment: Balance ₹0.00]`
     This gives the billing manager an instant visual view of the order's exact processing stage.
3. **Verified Live Order Flow:**
   - Walk through a complete real order in the UI from Pending ➔ Customer Sync ➔ Sales Order ➔ Invoice ➔ PDF Preview.
