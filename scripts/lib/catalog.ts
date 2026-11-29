/**
 * Maps a question-bank file name (without .json) to the exam it belongs to.
 * The files themselves carry no exam title, so it lives here. Edit titles in the DB afterwards if you like.
 * Where the official title is not certain the title is just the vendor + exam code.
 */
export type CatalogEntry = { code: string; title: string; provider: string };

const e = (provider: string, code: string, title: string): CatalogEntry => ({ provider, code, title });

export const CATALOG: Record<string, CatalogEntry> = {
  // AWS
  "aws-certified-advanced-networking-specialty-ans-c01": e("aws", "ANS-C01", "AWS Certified Advanced Networking – Specialty"),
  "aws-certified-ai-practitioner-aif-c01": e("aws", "AIF-C01", "AWS Certified AI Practitioner"),
  "aws-certified-cloud-practitioner-clf-c02": e("aws", "CLF-C02", "AWS Certified Cloud Practitioner"),
  "aws-certified-cloudops-engineer-associate-soa-c03": e("aws", "SOA-C03", "AWS Certified CloudOps Engineer – Associate"),
  "aws-certified-data-engineer-associate-dea-c01": e("aws", "DEA-C01", "AWS Certified Data Engineer – Associate"),
  "aws-certified-developer-associate-dva-c02": e("aws", "DVA-C02", "AWS Certified Developer – Associate"),
  "aws-certified-developer-associate-dva-c03": e("aws", "DVA-C03", "AWS Certified Developer – Associate (DVA-C03)"),
  "aws-certified-devops-engineer-professional-dop-c02": e("aws", "DOP-C02", "AWS Certified DevOps Engineer – Professional"),
  "aws-devops-engineer-professional": e("aws", "DOP-C01", "AWS Certified DevOps Engineer – Professional (DOP-C01)"),
  "aws-certified-generative-ai-developer-professional-aip-c01": e("aws", "AIP-C01", "AWS Certified Generative AI Developer – Professional"),
  "aws-certified-machine-learning-engineer-associate-mla-c01": e("aws", "MLA-C01", "AWS Certified Machine Learning Engineer – Associate"),
  "aws-certified-machine-learning-engineer-associate-mla-c02": e("aws", "MLA-C02", "AWS Certified Machine Learning Engineer – Associate (MLA-C02)"),
  "aws-certified-security-specialty-scs-c03": e("aws", "SCS-C03", "AWS Certified Security – Specialty"),
  "aws-certified-solutions-architect-associate-saa-c03": e("aws", "SAA-C03", "AWS Certified Solutions Architect – Associate"),
  "aws-certified-solutions-architect-professional-sap-c02": e("aws", "SAP-C02", "AWS Certified Solutions Architect – Professional"),

  // Google Cloud
  "associate-cloud-engineer": e("gcp", "GCP-ACE", "Associate Cloud Engineer"),
  "associate-data-practitioner": e("gcp", "GCP-ADP", "Associate Data Practitioner"),
  "associate-google-workspace-administrator": e("gcp", "GCP-AGWA", "Associate Google Workspace Administrator"),
  "cloud-digital-leader": e("gcp", "GCP-CDL", "Cloud Digital Leader"),
  "generative-ai-leader": e("gcp", "GCP-GAIL", "Generative AI Leader"),
  "professional-agentic-architect": e("gcp", "GCP-PAA", "Professional Agentic Architect"),
  "professional-chrome-enterprise-administrator": e("gcp", "GCP-PCEA", "Professional Chrome Enterprise Administrator"),
  "professional-chromeos-administrator": e("gcp", "GCP-PCOA", "Professional ChromeOS Administrator"),
  "professional-cloud-architect": e("gcp", "GCP-PCA", "Professional Cloud Architect"),
  "professional-cloud-database-engineer": e("gcp", "GCP-PCDBE", "Professional Cloud Database Engineer"),
  "professional-cloud-developer": e("gcp", "GCP-PCD", "Professional Cloud Developer"),
  "professional-cloud-devops-engineer": e("gcp", "GCP-PCDE", "Professional Cloud DevOps Engineer"),
  "professional-cloud-network-engineer": e("gcp", "GCP-PCNE", "Professional Cloud Network Engineer"),
  "professional-cloud-security-engineer": e("gcp", "GCP-PCSE", "Professional Cloud Security Engineer"),
  "professional-data-engineer": e("gcp", "GCP-PDE", "Professional Data Engineer"),
  "professional-machine-learning-engineer": e("gcp", "GCP-PMLE", "Professional Machine Learning Engineer"),
  "professional-security-operations-engineer": e("gcp", "GCP-PSOE", "Professional Security Operations Engineer"),

  // Microsoft
  "ab-210": e("microsoft", "AB-210", "Microsoft AB-210"),
  "ab-250": e("microsoft", "AB-250", "Microsoft AB-250"),
  "ab-400": e("microsoft", "AB-400", "Microsoft AB-400"),
  "ab-410": e("microsoft", "AB-410", "Microsoft AB-410"),
  "ab-620": e("microsoft", "AB-620", "Microsoft AB-620"),
  "ab-650": e("microsoft", "AB-650", "Microsoft AB-650"),
  "ai-200": e("microsoft", "AI-200", "Microsoft AI-200"),
  "ai-500": e("microsoft", "AI-500", "Microsoft AI-500"),
  "ai-901": e("microsoft", "AI-901", "Microsoft AI-901"),
  "az-802": e("microsoft", "AZ-802", "Microsoft AZ-802"),
  "az-900": e("microsoft", "AZ-900", "Microsoft Azure Fundamentals (AZ-900)"),
  "dp-750": e("microsoft", "DP-750", "Microsoft DP-750"),
  "gh-600": e("microsoft", "GH-600", "Microsoft GH-600"),
  "ms-700": e("microsoft", "MS-700", "Managing Microsoft Teams (MS-700)"),
  "ms-721": e("microsoft", "MS-721", "Collaboration Communications Systems Engineer (MS-721)"),
  "pl-200": e("microsoft", "PL-200", "Power Platform Functional Consultant (PL-200)"),
  "pl-300": e("microsoft", "PL-300", "Power BI Data Analyst (PL-300)"),
  "pl-400": e("microsoft", "PL-400", "Power Platform Developer (PL-400)"),
  "pl-900": e("microsoft", "PL-900", "Power Platform Fundamentals (PL-900)"),
  "sc-100": e("microsoft", "SC-100", "Cybersecurity Architect (SC-100)"),
  "sc-200": e("microsoft", "SC-200", "Security Operations Analyst (SC-200)"),
  "sc-300": e("microsoft", "SC-300", "Identity and Access Administrator (SC-300)"),
  "sc-401": e("microsoft", "SC-401", "Information Security Administrator (SC-401)"),
  "sc-500": e("microsoft", "SC-500", "Microsoft SC-500"),
  "sc-900": e("microsoft", "SC-900", "Security, Compliance, and Identity Fundamentals (SC-900)"),

  // CompTIA
  "220-1201": e("comptia", "220-1201", "CompTIA A+ Core 1 (220-1201)"),
  "220-1202": e("comptia", "220-1202", "CompTIA A+ Core 2 (220-1202)"),
  "ca1-005": e("comptia", "CA1-005", "CompTIA CA1-005"),
  "cas-005": e("comptia", "CAS-005", "CompTIA SecurityX (CAS-005)"),
  "cnx-001": e("comptia", "CNX-001", "CompTIA CloudNetX (CNX-001)"),
  "cs0-003": e("comptia", "CS0-003", "CompTIA CySA+ (CS0-003)"),
  "cs0-004": e("comptia", "CS0-004", "CompTIA CySA+ (CS0-004)"),
  "cv0-004": e("comptia", "CV0-004", "CompTIA Cloud+ (CV0-004)"),
  "cy0-001": e("comptia", "CY0-001", "CompTIA CY0-001"),
  "da0-002": e("comptia", "DA0-002", "CompTIA Data+ (DA0-002)"),
  "ds0-001": e("comptia", "DS0-001", "CompTIA DataSys+ (DS0-001)"),
  "dy0-001": e("comptia", "DY0-001", "CompTIA DataX (DY0-001)"),
  "fc0-u71": e("comptia", "FC0-U71", "CompTIA Tech+ (FC0-U71)"),
  "n10-009": e("comptia", "N10-009", "CompTIA Network+ (N10-009)"),
  "pk0-005": e("comptia", "PK0-005", "CompTIA Project+ (PK0-005)"),
  "pt0-003": e("comptia", "PT0-003", "CompTIA PenTest+ (PT0-003)"),
  "sk0-005": e("comptia", "SK0-005", "CompTIA Server+ (SK0-005)"),
  "sy0-701": e("comptia", "SY0-701", "CompTIA Security+ (SY0-701)"),
  "sy0-801": e("comptia", "SY0-801", "CompTIA Security+ (SY0-801)"),
  "xk0-006": e("comptia", "XK0-006", "CompTIA Linux+ (XK0-006)"),

  // PMI
  "capm": e("pmi", "CAPM", "Certified Associate in Project Management (CAPM)"),
  "cpmai": e("pmi", "CPMAI", "PMI Certified Professional in Managing AI (CPMAI)"),
  "dassm": e("pmi", "DASSM", "Disciplined Agile Scrum Master (DASSM)"),
  "pfmp": e("pmi", "PfMP", "Portfolio Management Professional (PfMP)"),
  "pgmp": e("pmi", "PgMP", "Program Management Professional (PgMP)"),
  "pmi-acp": e("pmi", "PMI-ACP", "PMI Agile Certified Practitioner (PMI-ACP)"),
  "pmi-cp": e("pmi", "PMI-CP", "PMI Construction Professional (PMI-CP)"),
  "pmi-pba": e("pmi", "PMI-PBA", "PMI Professional in Business Analysis (PMI-PBA)"),
  "pmi-rmp": e("pmi", "PMI-RMP", "PMI Risk Management Professional (PMI-RMP)"),
  "pmi-sp": e("pmi", "PMI-SP", "PMI Scheduling Professional (PMI-SP)"),
  "pmo-cp": e("pmi", "PMO-CP", "PMO Certified Professional (PMO-CP)"),
  "pmp": e("pmi", "PMP", "Project Management Professional (PMP)"),

  // Scrum.org
  "psk-i": e("scrum", "PSK-I", "Professional Scrum with Kanban (PSK I)"),
  "psm-i": e("scrum", "PSM-I", "Professional Scrum Master (PSM I)"),
  "psm-ii": e("scrum", "PSM-II", "Professional Scrum Master (PSM II)"),
  "pspo-i": e("scrum", "PSPO-I", "Professional Scrum Product Owner (PSPO I)"),
  "pspo-ii": e("scrum", "PSPO-II", "Professional Scrum Product Owner (PSPO II)"),

  // ISTQB
  "ata": e("istqb", "ATA", "ISTQB ATA"),
  "atm": e("istqb", "ATM", "ISTQB ATM"),
  "atta": e("istqb", "ATTA", "ISTQB ATTA"),
  "ct-act": e("istqb", "CT-ACT", "ISTQB CT-ACT"),
  "ct-ai": e("istqb", "CT-AI", "ISTQB Certified Tester AI Testing (CT-AI)"),
  "ct-genai": e("istqb", "CT-GenAI", "ISTQB Certified Tester Testing with Generative AI (CT-GenAI)"),
  "ct-pt": e("istqb", "CT-PT", "ISTQB Certified Tester Performance Testing (CT-PT)"),
  "ct-sec": e("istqb", "CT-SEC", "ISTQB Certified Tester Security Testing (CT-SEC)"),
  "ct-ste": e("istqb", "CT-STE", "ISTQB CT-STE"),
  "ct-ut": e("istqb", "CT-UT", "ISTQB Certified Tester Usability Testing (CT-UT)"),
  "ctal-att": e("istqb", "CTAL-ATT", "ISTQB CTAL-ATT"),
  "ctal-tae": e("istqb", "CTAL-TAE", "ISTQB Advanced Level Test Automation Engineering (CTAL-TAE)"),
  "ctal-tav4-0": e("istqb", "CTAL-TA-4.0", "ISTQB Advanced Level Test Analyst v4.0 (CTAL-TA)"),
  "ctal-tta": e("istqb", "CTAL-TTA", "ISTQB Advanced Level Technical Test Analyst (CTAL-TTA)"),
  "ctel-itp-atp": e("istqb", "CTEL-ITP-ATP", "ISTQB CTEL-ITP-ATP"),
  "ctfl-at": e("istqb", "CTFL-AT", "ISTQB Foundation Level Agile Tester (CTFL-AT)"),
  "ctfl-v4-0": e("istqb", "CTFL-4.0", "ISTQB Foundation Level v4.0 (CTFL)"),
  "istqb-agile-public": e("istqb", "ISTQB-AGILE", "ISTQB Agile (public)"),

  // NVIDIA
  "nca-aiio": e("nvidia", "NCA-AIIO", "NVIDIA NCA-AIIO"),
  "nca-genl": e("nvidia", "NCA-GENL", "NVIDIA NCA-GENL"),
  "nca-genm": e("nvidia", "NCA-GENM", "NVIDIA NCA-GENM"),
  "ncp-aai": e("nvidia", "NCP-AAI", "NVIDIA NCP-AAI"),
  "ncp-aii": e("nvidia", "NCP-AII", "NVIDIA NCP-AII"),
  "ncp-ain": e("nvidia", "NCP-AIN", "NVIDIA NCP-AIN"),
  "ncp-aio": e("nvidia", "NCP-AIO", "NVIDIA NCP-AIO"),
  "ncp-ousd": e("nvidia", "NCP-OUSD", "NVIDIA NCP-OUSD"),

  // Claude
  "cca-f": e("claude", "CCA-F", "Claude CCA-F"),
  "ccao-f": e("claude", "CCAO-F", "Claude CCAO-F"),
  "ccar-p": e("claude", "CCAR-P", "Claude CCAR-P"),
  "ccdv-f": e("claude", "CCDV-F", "Claude CCDV-F"),
};

/** Real exam length / passing mark where known; everything else gets the table defaults. */
export const EXAM_DEFAULTS: Record<string, { duration: number; total: number; pass: number }> = {
  "SAA-C03": { duration: 130, total: 65, pass: 72 },
  "GCP-PCA": { duration: 120, total: 50, pass: 70 },
};
