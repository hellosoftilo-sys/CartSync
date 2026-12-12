import { IUserRole } from "./user";

export interface INavItems {
    title: string,
    href: string;
    icon: string;
    badge?: string | number
    description?: string;
    role: IUserRole[]
    permission?: string | string[];
    matchPaths?: string[];
}

export type INavItem = INavItems;

export interface INavSection {
    title: string;
    items: INavItems[];
    collapsible?: boolean;
    defaultOpen?: boolean;
}