// আপনার User Role enum/type পাথ অনুযায়ী অ্যাডজাস্ট করে নিন

import { getDefaultDashboard, isUserPortalDisabledRoute } from "../lib/auth-utils";
import { siteConfig } from "./site.config";
import { INavSection } from "../types/NavItem";
import { IUserRole } from "../types/user";



const ALL_ROLES = [
  IUserRole.SUPER_ADMIN,
  IUserRole.ADMIN,
  IUserRole.USER,
];

/**
 * 1. Core Common Navigation (সব ইউজারের জন্য কমন)
 */
export const getCommonNavItems = (role: IUserRole): INavSection[] => {
  const defaultDashboard = getDefaultDashboard(role);

  return [
    {
      title: "General",
      items: [
        {
          title: "Overview",
          href: defaultDashboard,
          icon: "LayoutDashboard",
          role: ALL_ROLES,
          permission: [
            "analytics.view",
            "analytics.view_profit",
            "products.manage",
            "branches.manage",
            "users.manage",
            "settings.manage",
          ],
        },
      ],
    },
  ];
};

/**
 * 2. Commerce & Inventory Navigation (CartSync Multi-Branch & Catalog)
 */
export const commerceNavItems: INavSection[] = [
  {
    title: "Commerce & Inventory",
    items: [
      {
        title: "POS Counter",
        href: "/pos",
        icon: "MonitorSmartphone",
        role: ALL_ROLES,
        permission: "pos.checkout",
        matchPaths: ["/pos"],
      },
      {
        title: "Cash & Expenses",
        href: "/dashboard/cash-register",
        icon: "Wallet",
        role: ALL_ROLES,
        permission: "pos.checkout",
        matchPaths: ["/dashboard/cash-register"],
      },
      {
        title: "Sales & Orders",
        href: "/dashboard/orders",
        icon: "Receipt",
        role: ALL_ROLES,
        permission: "orders.view",
        matchPaths: ["/dashboard/orders"],
      },
      {
        title: "Customers & Due",
        href: "/dashboard/customers",
        icon: "UserCheck",
        role: ALL_ROLES,
        permission: "customers.view",
        matchPaths: ["/dashboard/customers"],
      },
      {
        title: "Growth & Campaigns",
        href: "/dashboard/campaigns",
        icon: "Megaphone",
        role: ALL_ROLES,
        permission: ["customers.view", "orders.view", "settings.manage"],
        matchPaths: ["/dashboard/campaigns"],
      },
      {
        title: "Products & Catalog",
        href: "/dashboard/products",
        icon: "Package",
        role: ALL_ROLES,
        permission: "catalog.view",
        matchPaths: ["/dashboard/products"],
      },
      {
        title: "Inventory & Transfers",
        href: "/dashboard/inventory",
        icon: "Warehouse",
        role: ALL_ROLES,
        permission: "inventory.view",
        matchPaths: ["/dashboard/inventory"],
      },
      {
        title: "Dead Stock Alerts",
        href: "/inventory/dead-stock",
        icon: "AlertTriangle",
        role: ALL_ROLES,
        permission: "inventory.view",
        matchPaths: ["/inventory/dead-stock"],
      },
      {
        title: "Branches & Warehouses",
        href: "/dashboard/branches",
        icon: "Store",
        role: ALL_ROLES,
        permission: "branches.manage",
        matchPaths: ["/dashboard/branches"],
      },
    ],
  },
];

/**
 * 3. Core Admin & Super Admin Navigation (সিস্টেম ও ইউজার ম্যানেজমেন্ট)
 */
export const adminNavItems: INavSection[] = [
  {
    title: "Administration",
    collapsible: true,
    defaultOpen: false,
    items: [
      {
        title: "Users & Access",
        href: "/admin/users",
        icon: "Users",
        role: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
        permission: ["users.manage", "roles.manage"],
        matchPaths: [
          "/admin/users",
          "/admin/dashboard/users",
          "/admin/admins",
          "/admin/dashboard/admins",
          "/admin/roles",
        ],
      },
      {
        title: "System & Settings",
        href: "/admin/settings",
        icon: "Settings",
        role: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
        permission: ["settings.manage", "system.manage"],
        matchPaths: [
          "/admin/settings",
          "/admin/dashboard/settings",
          "/admin/notifications",
          "/admin/system",
          "/admin/activity-logs",
          "/admin/dashboard/audit-logs",
        ],
      },
    ],
  },
];

/**
 * 3. Core Standard User Navigation (সাধারণ ইউজারদের বেসিক মেনু)
 */
export const userNavItems: INavSection[] = [
  {
    title: "Workspace",
    items: [
      {
        title: "My Activity",
        href: "/user/dashboard/activity",
        icon: "Activity",
        role: [IUserRole.USER],
      },
    ],
  },
];

/**
 * 4. Custom Client Modules (নতুন ক্লায়েন্টের জন্য কাস্টম ফিচার এখানে যোগ করবেন)
 * উদাহরণ: কোনো ক্লায়েন্টের জন্য CRM, POS, বা Course মডিউল বানালে Core কোডে হাত না দিয়ে এখানে যোগ করবেন।
 */
export const customNavItems: INavSection[] = [
  // {
  //   title: "Client Module",
  //   items: [
  //     {
  //       title: "Custom Feature",
  //       href: "/admin/dashboard/custom-feature",
  //       icon: "Box",
  //       role: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
  //     },
  //   ],
  // },
];

/**
 * Role-based Dynamic Navigation Generator
 * এটি অটোমেটিক রোল অনুযায়ী Core + Custom মেনু ফিল্টার করে রিটার্ন করবে।
 */
export const getNavItemsByRole = (role: IUserRole): INavSection[] => {
  const commonNav = getCommonNavItems(role);

  let roleSpecificNav: INavSection[] = [];

  switch (role) {
    case IUserRole.SUPER_ADMIN:
    case IUserRole.ADMIN:
      roleSpecificNav = [...commerceNavItems, ...adminNavItems];
      break;

    case IUserRole.USER:
      roleSpecificNav = [...commerceNavItems, ...userNavItems];
      break;

    default:
      roleSpecificNav = [];
  }

  // Core এবং Custom মেনু একসাথে করে বর্তমান ইউজারের রোল অনুযায়ী আইটেম ফিল্টার করা হচ্ছে
  const combinedSections = [...commonNav, ...roleSpecificNav, ...customNavItems];

  return combinedSections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          item.role.includes(role) &&
          // Feature flags: hide links to disabled zones
          !isUserPortalDisabledRoute(item.href) &&
          !(item.href === "/" && !siteConfig.features.enablePublicLanding)
      ),
    }))
    .filter((section) => section.items.length > 0); // যে সেকশনে কোনো আইটেম নেই সেটি হাইড থাকবে
};