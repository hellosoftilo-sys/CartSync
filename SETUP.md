# FDE Core Web — Setup, Rebranding & Mode Switching Guide

`fde-core-web` is a multi-mode Frontend Core Engine that supports both **Public-Facing SaaS/Portals** and **Private/Internal Software (CRM/ERP/POS)** from a single configuration file—without editing `core/` code.

---

## 1. Environment Variables (`.env`)

Create or update `.env` at the project root:

```env
# Backend API base URL (used by serverFetch & token refresh)
BACKEND_URL=http://localhost:5000
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000

# Public URL of this frontend (used for metadata, robots.txt & sitemap)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# MUST match the backend's JWT access-token signing secret
JWT_ACCESS_SECRET=your_super_secret_jwt_access_key

# Optional: share auth cookies across subdomains (e.g. .acme.com)
# COOKIE_DOMAIN=.example.com

# Optional: override backend cookie/endpoint names if your API differs
# BACKEND_ACCESS_COOKIE_NAME=accessToken
# BACKEND_REFRESH_COOKIE_NAME=refreshToken
# BACKEND_REFRESH_ENDPOINT=/auth/refresh-token
```

> **Important:** `proxy.ts` verifies the access token using `JWT_ACCESS_SECRET`. If it is missing, every session is treated as unauthenticated.

---

## 2. 5-Minute Client Rebranding Checklist

1. **Edit `src/config/site.config.ts`:**
   - Update `appName`, `description`, `supportEmail`, `siteUrl`.
   - Set a unique `appSlug` (lowercase letters, digits, underscores—e.g. `"acme_crm"`). This namespaces auth cookies (`acme_crm_access_token`, `acme_crm_refresh_token`) so multiple apps on `localhost` or shared domains never collide.
   - Replace `logoUrl` (`/logo.svg`) and `faviconUrl` (`/favicon.ico`) in `public/`.
   - Set `theme.primaryColor`, `theme.secondaryColor`, and `theme.accentColor` (injected as `--color-primary`, `--color-secondary`, `--color-accent` on `<html>`).
2. **Edit `src/config/navigation.config.ts`:**
   - Add client-specific sidebar links inside `customNavItems` (leave `getCommonNavItems`, `adminNavItems`, and `userNavItems` untouched).
3. **Add Client Modules in Custom Zones:**
   - UI components → `src/components/module/custom/`
   - API services → `src/services/custom/`
   - Routes → `src/app/(dashboard)/...`

---

## 3. Application Mode Switching (`siteConfig.features`)

Toggle application behavior in `src/config/site.config.ts`:

### Public SaaS / Portal Mode
```ts
features: {
  allowPublicSignup: true,               // Enables /signup & shows Sign Up link on /signin
  enableUserPortal: true,                // Enables /user/* routes & User dashboard
  enablePublicLanding: true,             // Serves / and allows search engine indexing
  requirePasswordChangeOnFirstLogin: true,
}
```

### Private / Internal CRM / ERP / POS Mode
```ts
features: {
  allowPublicSignup: false,              // Redirects /signup -> /signin; hides Sign Up link (use Admin Invite modal)
  enableUserPortal: false,               // Redirects /user/* -> /admin/dashboard; USER role lands on /my-profile
  enablePublicLanding: false,            // Redirects / -> /signin & sets noindex + Disallow: / in robots.txt
  requirePasswordChangeOnFirstLogin: true, // Forces invited/reset users to /change-password first
}
```

---

## 4. Pulling Upstream Core Updates

Because client features live in `src/components/module/custom/`, `src/services/custom/`, and `site.config.ts`, pulling future core engine updates stays conflict-free:

```bash
git remote add upstream <CORE_REPO_URL>   # first time only
git fetch upstream
git merge upstream/main
```

Resolve any `site.config.ts` or `navigation.config.ts` diffs if new flags were introduced, then run `tsc --noEmit` and `eslint src`.
