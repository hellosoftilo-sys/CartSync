# Custom UI Modules (`src/components/module/custom/`)

This directory is **100% owned by your client project**. Never modify files inside `src/components/module/core/`, `src/components/common/`, or `src/services/core/` for client-specific features—doing so causes merge conflicts when pulling upstream updates from `fde-core-web`.

## How to Add a Client Feature

1. **Create your module UI here:**
   ```text
   src/components/module/custom/
   └── invoices/
       ├── InvoiceTable.tsx
       └── InvoiceFormModal.tsx
   ```
   Reuse primitives from `@/src/components/common/` (`FormInput`, `FormSelect`, `SubmitButton`, `DataTable`, `ConfirmModal`).

2. **Create your API service in `src/services/custom/`:**
   Call `serverFetch` from `@/src/lib/serverFetch` so cookies, `appSlug` isolation, and automatic `401` token refresh work out of the box.

3. **Mount the route under `src/app/(dashboard)/`:**
   ```text
   src/app/(dashboard)/admin/dashboard/invoices/page.tsx
   ```
   `src/proxy.ts` automatically protects `/admin/*` and `/user/*` routes using `canAccessRoute()`.

4. **Register the link in `src/config/navigation.config.ts`:**
   Add your route to `customNavItems`:
   ```ts
   export const customNavItems: INavSection[] = [
     {
       title: "Billing",
       items: [
         {
           title: "Invoices",
           href: "/admin/dashboard/invoices",
           icon: "Box",
           role: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
         },
       ],
     },
   ];
   ```
