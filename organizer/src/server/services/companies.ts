// Data access for companies and sites. Every query is scoped by userId (ownership check).
// Plain functions taking userId so JSON API routes for the mobile app can reuse them.

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, sites, type Company, type Site } from "@/db/schema";
import type { CompanyInput, SiteInput } from "@/lib/validation";

function companyValues(input: CompanyInput) {
  return {
    name: input.name,
    address: input.address,
    country: input.country,
    regNo: input.regNo,
    vatId: input.vatId,
    hourlyRateCents: input.hourlyRate,
    currency: input.currency,
    overtimeAfterMinutes: input.overtimeAfterHours,
    overtimeSurchargePct: input.overtimeSurchargePct,
    saturdaySurchargePct: input.saturdaySurchargePct,
    sundaySurchargePct: input.sundaySurchargePct,
  };
}

export async function listCompanies(userId: string, opts: { includeArchived?: boolean } = {}): Promise<Company[]> {
  return db
    .select()
    .from(companies)
    .where(opts.includeArchived ? eq(companies.userId, userId) : and(eq(companies.userId, userId), eq(companies.archived, false)))
    .orderBy(asc(companies.name));
}

export async function getCompany(userId: string, id: string): Promise<Company | undefined> {
  const [row] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.id, id), eq(companies.userId, userId)))
    .limit(1);
  return row;
}

/** `logo`: undefined = keep, null = remove, string = new data URL. */
export async function createCompany(userId: string, input: CompanyInput, logo?: string | null): Promise<Company> {
  const [row] = await db
    .insert(companies)
    .values({ userId, ...companyValues(input), logo: logo ?? null })
    .returning();
  return row;
}

export async function updateCompany(userId: string, id: string, input: CompanyInput, logo?: string | null) {
  const [row] = await db
    .update(companies)
    .set({ ...companyValues(input), ...(logo !== undefined ? { logo } : {}) })
    .where(and(eq(companies.id, id), eq(companies.userId, userId)))
    .returning();
  return row;
}

export async function setCompanyArchived(userId: string, id: string, archived: boolean) {
  await db
    .update(companies)
    .set({ archived })
    .where(and(eq(companies.id, id), eq(companies.userId, userId)));
}

export async function listSites(userId: string, companyId?: string, opts: { includeArchived?: boolean } = {}): Promise<Site[]> {
  const conds = [eq(sites.userId, userId)];
  if (companyId) conds.push(eq(sites.companyId, companyId));
  if (!opts.includeArchived) conds.push(eq(sites.archived, false));
  return db
    .select()
    .from(sites)
    .where(and(...conds))
    .orderBy(asc(sites.name));
}

export async function getSite(userId: string, id: string): Promise<Site | undefined> {
  const [row] = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, id), eq(sites.userId, userId)))
    .limit(1);
  return row;
}

export async function createSite(userId: string, input: SiteInput): Promise<Site | null> {
  if (!(await getCompany(userId, input.companyId))) return null;
  const [row] = await db
    .insert(sites)
    .values({ userId, companyId: input.companyId, name: input.name, address: input.address })
    .returning();
  return row;
}

export async function updateSite(userId: string, id: string, input: Omit<SiteInput, "companyId">) {
  await db
    .update(sites)
    .set({ name: input.name, address: input.address })
    .where(and(eq(sites.id, id), eq(sites.userId, userId)));
}

export async function setSiteArchived(userId: string, id: string, archived: boolean) {
  await db
    .update(sites)
    .set({ archived })
    .where(and(eq(sites.id, id), eq(sites.userId, userId)));
}

/** Checks that a site (if given) belongs to the user and to the company. */
export async function siteBelongsTo(userId: string, companyId: string, siteId: string | null): Promise<boolean> {
  if (!siteId) return true;
  const site = await getSite(userId, siteId);
  return !!site && site.companyId === companyId;
}
