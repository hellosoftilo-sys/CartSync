# Custom API Services (`src/services/custom/`)

This directory is **100% owned by your client project** and is never touched by upstream `fde-core-web` updates.

## Guidelines

- Always use `"use server"` (or server-only helpers) and route requests through `serverFetch` (`src/lib/serverFetch.ts`).
- `serverFetch` automatically:
  - Reads the app-namespaced cookies (`${siteConfig.appSlug}_access_token`, `${siteConfig.appSlug}_refresh_token`).
  - Forwards them to your backend using `BACKEND_COOKIE_NAMES`.
  - Handles `401` responses with single-flight token refresh and retry.
- Parse responses with `parseApiResponse<T>(res)` from `src/services/core/api.types.ts` for consistent `{ success, message, data, meta }` envelopes.

## Example

```ts
"use server";

import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export interface IInvoice {
  id: string;
  number: string;
  amount: number;
}

export const getInvoices = async (): Promise<IApiResponse<IInvoice[]>> => {
  const res = await serverFetch.get("/invoices");
  return parseApiResponse<IInvoice[]>(res);
};
```
