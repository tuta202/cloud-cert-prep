/**
 * Which image in the `exam-logos` bucket belongs to which exam.
 * AWS and Google Cloud have a badge per certification, Microsoft has one per level (fundamentals / associate / expert);
 * every other exam shows its vendor's logo (`vendor-<provider>.png`).
 */
const AWS: Record<string, string> = {
  "CLF-C02": "aws-clf-badge.png", "AIF-C01": "aws-aif-badge.png", "SAA-C03": "aws-saa-badge.png", "SAP-C02": "aws-sap-badge.png",
  "DVA-C02": "aws-dva-badge.png", "DVA-C03": "aws-dva-badge.png", "SOA-C03": "aws-cloudops-badge.png", "DEA-C01": "aws-dea-badge.png",
  "MLA-C01": "aws-mla-badge.png", "MLA-C02": "aws-mla-badge.png", "DOP-C02": "aws-dop-badge.png", "DOP-C01": "aws-dop-badge.png",
  "SCS-C03": "aws-scs-badge.png", "ANS-C01": "aws-ans-badge.png", "AIP-C01": "aws-gdp-badge.png",
};

// Google Cloud: the official "Google Cloud Certified" badges (no badge exists for the two Chrome exams).
const GCP: Record<string, string> = Object.fromEntries(
  ["ACE", "ADP", "AGWA", "CDL", "GAIL", "PAA", "PCA", "PCDBE", "PCD", "PCDE", "PCNE", "PCSE", "PDE", "PMLE", "PSOE"].map((k) => [
    `GCP-${k}`,
    `gcp-${k.toLowerCase()}-badge.png`,
  ]),
);

// Microsoft: the exact "Microsoft Certified" badge where Credly publishes one (the Fundamentals exams), otherwise the
// badge of the certification's level as stated on its Microsoft Learn page. Exams whose Learn page could not be found
// keep the plain vendor logo rather than a guessed level.
const MICROSOFT: Record<string, string> = {
  "AI-901": "ms-azure-ai-fundamentals-badge.png",
  "PL-900": "ms-power-platform-fundamentals-badge.png",
  "SC-900": "ms-security-fundamentals-badge.png",
  "MS-700": "ms-associate.svg", "MS-721": "ms-associate.svg", "PL-200": "ms-associate.svg", "PL-300": "ms-associate.svg",
  "PL-400": "ms-associate.svg", "SC-200": "ms-associate.svg", "SC-300": "ms-associate.svg", "SC-401": "ms-associate.svg",
  "AB-210": "ms-associate.svg", "AB-250": "ms-associate.svg", "AB-400": "ms-associate.svg", "AB-650": "ms-associate.svg",
  "AI-200": "ms-associate.svg", "AZ-802": "ms-associate.svg",
  "SC-100": "ms-expert.svg", "AI-500": "ms-expert.svg",
};

export const logoFile = (code: string, provider: string) => AWS[code] ?? GCP[code] ?? MICROSOFT[code] ?? `vendor-${provider}.png`;

export const logoUrl = (base: string, code: string, provider: string) =>
  `${base.replace(/\/$/, "")}/storage/v1/object/public/exam-logos/${logoFile(code, provider)}`;
