# Official IDX Issuer Logos (`public/logos/`)

Place verified official company logo files here using uppercase IDX ticker filenames:

- `BBCA.svg` or `BBCA.png`
- `BBRI.svg` or `BBRI.png`
- `BMRI.svg` or `BMRI.png`
- `PTBA.svg` or `PTBA.png`
- `ASII.svg` or `ASII.png`

After placing a verified logo file in this folder, register it in `lib/company-logos.ts` (`COMPANY_LOGO_MAP`):

```ts
export const COMPANY_LOGO_MAP: Record<string, string> = {
  BBCA: "/logos/BBCA.svg",
  BBRI: "/logos/BBRI.svg",
};
```

Any issuer without a registered logo file automatically renders a crisp, sector-coded institutional squircle monogram via `<CompanyLogo />` with zero broken images and zero 404 requests.
