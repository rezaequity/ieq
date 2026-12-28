import { describe, expect, it } from "vitest";
import {
  buildShareholdersCsvTemplate,
  classifyHolderType,
  parseShareholdersCsv,
} from "@/lib/shareholders";

describe("shareholders: KSEI CSV parsing & holder classification", () => {
  it("parses valid KSEI / generic shareholder CSV rows cleanly", () => {
    const csv = buildShareholdersCsvTemplate();
    const res = parseShareholdersCsv(csv);
    expect(res.rejected).toHaveLength(0);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0].ticker).toBe("AADI");
    expect(res.rows[0].ownershipPct).toBe(41.1);
    expect(res.rows[0].holderType).toBe("controlling");
    expect(res.rows[1].holderType).toBe("public");
  });

  it("classifies institutional, controlling, treasury, and public holders", () => {
    expect(classifyHolderType("", "Negara Republik Indonesia")).toBe("controlling");
    expect(classifyHolderType("", "The Vanguard Group Inc")).toBe("institution");
    expect(classifyHolderType("", "Saham Treasuri")).toBe("treasury");
    expect(classifyHolderType("", "Masyarakat (<5%)")).toBe("public");
  });

  it("rejects out-of-range ownership percentages without fabricating values", () => {
    const badCsv = [
      "ticker,holder_name,ownership_pct",
      "AADI,Valid Holder,25.5",
      "AADI,Bad Over 100,140",
      "AADI,Bad Negative,-5",
    ].join("\n");
    const res = parseShareholdersCsv(badCsv);
    expect(res.rows).toHaveLength(1);
    expect(res.rejected).toHaveLength(2);
  });
});
