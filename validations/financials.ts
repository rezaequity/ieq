import { z } from "zod";

export const companyFinancialsQuerySchema = z.object({
  frequency: z.enum(["annual", "quarterly", "semiannual", "ttm", "ytd"]).default("annual"),
  currency: z.enum(["reported", "IDR", "USD"]).default("reported"),
});

export type CompanyFinancialsQuery = z.infer<typeof companyFinancialsQuerySchema>;
