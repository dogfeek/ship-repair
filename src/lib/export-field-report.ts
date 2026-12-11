import cirrusLogo from "@/assets/cirrus-logo.png";
import {
  parseTechnicianReportDescription,
  type TechnicianReport,
} from "@/api/project-qc.ts";
import { fetchAuthenticatedImageAsDataUrl } from "@/lib/authenticated-file.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "").replace(/\r?\n/g, " ");
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getStatusLabel(status: string | undefined, lang: "th" | "en"): { label: string; badgeClass: string } {
  const s = (status ?? "").toLowerCase();
  if (s === "approved" || s === "invoiced") {
    return {
      label: lang === "th" ? "อนุมัติแล้ว" : "Approved",
      badgeClass: "badge-approved",
    };
  }
  if (s === "draft") {
    return {
      label: lang === "th" ? "รอแก้ไข (Draft)" : "Revision Required",
      badgeClass: "badge-draft",
    };
  }
  return {
    label: lang === "th" ? "รอตรวจอนุมัติ" : "Pending Review",
    badgeClass: "badge-pending",
  };
}

export type FieldReportPrintInput = {
  lang: "th" | "en";
  report: TechnicianReport;
  technicianName: string;
  jobCode: string;
  vesselName?: string | null;
  projectName?: string | null;
  workOrderNumber?: string | null;
  workOrderTitle?: string | null;
  location?: string | null;
  checkoutProgress?: string | null;
  statusLabel?: string;
};

export async function openFieldReportPrint(input: FieldReportPrintInput): Promise<boolean> {
  const win = window.open("", "_blank", "width=960,height=900");
  if (!win) return false;

  const isTh = input.lang === "th";
  if (win.closed) return false;
  win.document.open();
  win.document.write(
    `<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#334155;">${
      isTh ? "กำลังจัดเตรียมรายงานและโหลดรูปภาพสำหรับพิมพ์..." : "Preparing field report & loading photos..."
    }</body></html>`,
  );
  win.document.close();

  const photoUrls = (input.report.photoUrls ?? []).filter(Boolean);
  const resolvedPairs = await Promise.all(
    photoUrls.map(async (u) => [u, await fetchAuthenticatedImageAsDataUrl(u)] as const),
  );
  const photoMap = new Map(resolvedPairs);
  const parsed = parseTechnicianReportDescription(input.report.workDescription);
  const statusInfo = getStatusLabel(input.report.status, input.lang);
  const displayStatus = input.statusLabel || statusInfo.label;
  const generatedAt = new Date().toLocaleString(isTh ? "th-TH" : "en-US");
  const reportDate = (input.report.date || input.report.createdAt || "").slice(0, 10) || "—";
  const workTypeText = input.report.rawWorkType || input.report.workType || "";
  const hoursText =
    input.report.hoursWorked !== undefined && input.report.hoursWorked !== null
      ? `${input.report.hoursWorked} ${isTh ? "ชม." : "hrs"}`
      : "—";
  const progressText = input.checkoutProgress ? `${input.checkoutProgress}` : "—";

  const photosHtml = photoUrls
    .map((u, idx) => {
      const dataUrl = photoMap.get(u);
      if (!dataUrl) return "";
      return `
        <div class="photo-card">
          <img src="${escapeHtml(dataUrl)}" alt="Photo ${idx + 1}" />
          <div class="photo-caption">${isTh ? "ภาพประกอบหน้างาน" : "Field Photo"} #${idx + 1}</div>
        </div>
      `;
    })
    .filter(Boolean)
    .join("");

  const html = `<!doctype html>
<html lang="${input.lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(isTh ? "รายงานช่างภาคสนาม" : "Field Service Report")} · ${escapeHtml(input.jobCode)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "IBM Plex Sans Thai", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      font-size: 12px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #0b1f3a;
      color: #fff;
      padding: 10px 20px;
      border-bottom: 2px solid #2dd4bf;
    }
    .no-print-actions { display: flex; gap: 8px; }
    .btn {
      border: 0;
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary { background: #2dd4bf; color: #0b1f3a; }
    .btn-ghost { background: rgba(255,255,255,0.12); color: #fff; }
    .page {
      max-width: 210mm;
      margin: 18px auto;
      background: #fff;
      padding: 18mm 16mm;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(11, 31, 58, 0.12);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2.5px solid #0b1f3a;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { height: 34px; width: auto; object-fit: contain; }
    .brand-title { font-size: 17px; font-weight: 700; color: #0b1f3a; letter-spacing: -0.01em; }
    .brand-sub { font-size: 11px; color: #475569; }
    .doc-meta { text-align: right; }
    .doc-code { font-family: ui-monospace, monospace; font-size: 13px; font-weight: 700; color: #0b1f3a; }
    .badge {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      border: 1px solid;
    }
    .badge-approved { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
    .badge-draft { background: #fffbeb; color: #b45309; border-color: #fde68a; }
    .badge-pending { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px 14px;
      margin-top: 14px;
      padding: 12px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .meta-item { display: flex; flex-direction: column; }
    .meta-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
    .meta-val { font-size: 12.5px; font-weight: 600; color: #0f172a; margin-top: 1px; }
    .mono { font-family: ui-monospace, monospace; }
    .section { margin-top: 14px; page-break-inside: avoid; }
    .section-title {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0b1f3a;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .section-title::before {
      content: "";
      display: inline-block;
      width: 3px;
      height: 13px;
      background: #0d9488;
      border-radius: 2px;
    }
    .box {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      background: #fff;
      white-space: pre-wrap;
      font-size: 12px;
      color: #1e293b;
    }
    .box-amber { background: #fffbeb; border-color: #fde68a; color: #78350f; }
    .box-teal { background: #f0fdfa; border-color: #99f6e4; color: #134e4a; }
    .photos-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .photo-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      background: #f8fafc;
      page-break-inside: avoid;
    }
    .photo-card img {
      width: 100%;
      height: 170px;
      object-fit: cover;
      display: block;
    }
    .photo-caption {
      padding: 5px 8px;
      font-size: 10.5px;
      color: #475569;
      text-align: center;
      border-top: 1px solid #e2e8f0;
    }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px dashed #cbd5e1;
      page-break-inside: avoid;
    }
    .sig-box { text-align: center; }
    .sig-line { margin: 34px auto 6px; width: 85%; border-bottom: 1px solid #64748b; }
    .sig-role { font-size: 11px; font-weight: 700; color: #0f172a; }
    .sig-name { font-size: 10.5px; color: #64748b; }
    .footer {
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748b;
    }
    @media print {
      body { background: #fff; }
      .no-print { display: none !important; }
      .page { margin: 0; padding: 0; border-radius: 0; box-shadow: none; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <div>
      <strong>${escapeHtml(isTh ? "ตัวอย่างเอกสารรายงานช่าง (A4)" : "Field Service Report Preview (A4)")}</strong>
      <span style="opacity:0.75;margin-left:8px;font-size:11.5px;">${escapeHtml(input.jobCode)}</span>
    </div>
    <div class="no-print-actions">
      <button class="btn btn-primary" onclick="window.print()">${escapeHtml(isTh ? "พิมพ์ / บันทึกเป็น PDF" : "Print / Save as PDF")}</button>
      <button class="btn btn-ghost" onclick="window.close()">${escapeHtml(isTh ? "ปิด" : "Close")}</button>
    </div>
  </div>

  <div class="page">
    <div class="header">
      <div class="brand">
        <img src="${cirrusLogo}" alt="Cirrus Group" />
        <div>
          <div class="brand-title">${escapeHtml(isTh ? "รายงานการปฏิบัติงานช่างภาคสนาม" : "FIELD SERVICE REPORT")}</div>
          <div class="brand-sub">Cirrus Group · Ship Repair Operations</div>
        </div>
      </div>
      <div class="doc-meta">
        <div class="doc-code">${escapeHtml(input.report.reportNumber ? `#${input.report.reportNumber}` : input.jobCode)}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(isTh ? "วันที่รายงาน" : "Report Date")}: <span class="mono">${escapeHtml(reportDate)}</span></div>
        <span class="badge ${statusInfo.badgeClass}">${escapeHtml(displayStatus)}</span>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "เรือ / โครงการ" : "Vessel / Project")}</span>
        <span class="meta-val">${escapeHtml([input.vesselName, input.projectName].filter(Boolean).join(" · ") || "—")}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "รหัสงาน" : "Job Code")}</span>
        <span class="meta-val mono">${escapeHtml(input.jobCode || "—")}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "ช่างผู้ปฏิบัติงาน" : "Technician")}</span>
        <span class="meta-val">${escapeHtml(input.technicianName)}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "ประเภทงาน / ตำแหน่ง" : "Work Type / Location")}</span>
        <span class="meta-val">${escapeHtml([workTypeText, input.location].filter(Boolean).join(" · ") || "—")}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "ระยะเวลาปฏิบัติงาน" : "Hours Worked")}</span>
        <span class="meta-val mono">${escapeHtml(hoursText)}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(isTh ? "สถานะความคืบหน้า" : "Checkout Progress")}</span>
        <span class="meta-val">${escapeHtml(progressText)}</span>
      </div>
    </div>

    <div class="section">
      <div class="section-title">${escapeHtml(isTh ? "สรุปรายละเอียดงานที่ทำ" : "Work Summary")}</div>
      <div class="box">${escapeHtml(parsed.summary || (isTh ? "ไม่มีรายละเอียดเพิ่มเติม" : "No work summary provided."))}</div>
    </div>

    ${
      parsed.issues
        ? `<div class="section">
            <div class="section-title">${escapeHtml(isTh ? "ปัญหา / อุปสรรคที่พบหน้างาน" : "Issues Encountered")}</div>
            <div class="box box-amber">${escapeHtml(parsed.issues)}</div>
          </div>`
        : ""
    }

    ${
      parsed.recommendations
        ? `<div class="section">
            <div class="section-title">${escapeHtml(isTh ? "ข้อเสนอแนะ / งานที่ต้องทำต่อ" : "Recommendations / Follow-up")}</div>
            <div class="box box-teal">${escapeHtml(parsed.recommendations)}</div>
          </div>`
        : ""
    }

    ${
      photosHtml
        ? `<div class="section">
            <div class="section-title">${escapeHtml(isTh ? `ภาพถ่ายหลักฐานหน้างาน (${photoUrls.length} ภาพ)` : `Photo Evidence (${photoUrls.length})`)}</div>
            <div class="photos-grid">${photosHtml}</div>
          </div>`
        : ""
    }

    <div class="signatures">
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-role">${escapeHtml(isTh ? "ผู้รายงาน (ช่างเทคนิค)" : "Reported By (Technician)")}</div>
        <div class="sig-name">${escapeHtml(input.technicianName)}</div>
      </div>
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-role">${escapeHtml(isTh ? "ผู้ตรวจสอบ / หัวหน้างาน" : "Reviewed By (Supervisor / QC)")}</div>
        <div class="sig-name">${escapeHtml(isTh ? "วันที่ ____/____/______" : "Date ____/____/______")}</div>
      </div>
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-role">${escapeHtml(isTh ? "ตัวแทนลูกค้า / กัปตันเรือ" : "Customer / Vessel Rep.")}</div>
        <div class="sig-name">${escapeHtml(isTh ? "วันที่ ____/____/______" : "Date ____/____/______")}</div>
      </div>
    </div>

    <div class="footer">
      <span>Cirrus Group · Ship Repair Operations Portal</span>
      <span>${escapeHtml(isTh ? "พิมพ์เมื่อ" : "Generated")}: ${escapeHtml(generatedAt)}</span>
    </div>
  </div>
</body>
</html>`;

  if (win.closed) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

export type FieldReportSummaryRow = {
  date: string;
  jobCode: string;
  technicianName: string;
  vesselName: string;
  workOrderTitle: string;
  workType: string;
  hoursWorked: string;
  status: string;
  summary: string;
  issues: string;
  recommendations: string;
};

export function openFieldReportsSummaryPrint(
  rows: FieldReportSummaryRow[],
  lang: "th" | "en",
): boolean {
  const win = window.open("", "_blank", "width=1120,height=840");
  if (!win) return false;

  const isTh = lang === "th";
  const generatedAt = new Date().toLocaleString(isTh ? "th-TH" : "en-US");
  const approvedCount = rows.filter((r) => r.status === "approved" || r.status === "invoiced").length;
  const pendingCount = rows.filter((r) => r.status === "submitted").length;
  const draftCount = rows.filter((r) => r.status === "draft").length;

  const rowsHtml =
    rows.length > 0
      ? rows
          .map(
            (r, idx) => `
          <tr>
            <td class="center mono">${idx + 1}</td>
            <td class="mono nowrap">${escapeHtml(r.date || "—")}</td>
            <td class="mono nowrap"><strong>${escapeHtml(r.jobCode || "—")}</strong></td>
            <td>${escapeHtml(r.technicianName || "—")}</td>
            <td>${escapeHtml(r.vesselName || "—")}</td>
            <td>${escapeHtml(r.workType || "—")}</td>
            <td class="right mono">${escapeHtml(r.hoursWorked || "—")}</td>
            <td>${escapeHtml(getStatusLabel(r.status, lang).label)}</td>
            <td>${escapeHtml(r.summary || "—")}${r.issues ? `<div class="issue-text">! ${escapeHtml(r.issues)}</div>` : ""}</td>
          </tr>`,
          )
          .join("")
      : `<tr><td colspan="9" class="center muted">${escapeHtml(isTh ? "ไม่พบรายการรายงาน" : "No reports found")}</td></tr>`;

  const html = `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(isTh ? "สรุปรายงานช่างภาคสนาม" : "Field Reports Summary")}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "IBM Plex Sans Thai", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #0b1f3a;
      color: #fff;
      padding: 10px 20px;
      border-bottom: 2px solid #2dd4bf;
    }
    .btn {
      border: 0;
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary { background: #2dd4bf; color: #0b1f3a; }
    .btn-ghost { background: rgba(255,255,255,0.12); color: #fff; margin-left: 6px; }
    .page {
      max-width: 297mm;
      margin: 16px auto;
      background: #fff;
      padding: 14mm;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(11, 31, 58, 0.12);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 10px;
      border-bottom: 2px solid #0b1f3a;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { height: 30px; width: auto; }
    .title { font-size: 16px; font-weight: 700; color: #0b1f3a; }
    .sub { font-size: 10.5px; color: #475569; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin: 12px 0;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 12px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 10px; color: #64748b; font-weight: 700; text-transform: uppercase; }
    .kpi-val { font-size: 16px; font-weight: 700; color: #0b1f3a; font-family: ui-monospace, monospace; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th {
      background: #0b1f3a;
      color: #fff;
      text-align: left;
      padding: 7px 8px;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    td {
      border-bottom: 1px solid #e2e8f0;
      padding: 6px 8px;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .mono { font-family: ui-monospace, monospace; }
    .nowrap { white-space: nowrap; }
    .center { text-align: center; }
    .right { text-align: right; }
    .muted { color: #64748b; font-size: 10px; }
    .issue-text { color: #b45309; font-size: 10px; margin-top: 2px; }
    @media print {
      body { background: #fff; }
      .no-print { display: none !important; }
      .page { margin: 0; padding: 0; border-radius: 0; box-shadow: none; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <strong>${escapeHtml(isTh ? `สรุปรายงานช่าง (${rows.length} รายการ)` : `Field Reports Summary (${rows.length})`)}</strong>
    <div>
      <button class="btn btn-primary" onclick="window.print()">${escapeHtml(isTh ? "พิมพ์ / บันทึกเป็น PDF" : "Print / Save as PDF")}</button>
      <button class="btn btn-ghost" onclick="window.close()">${escapeHtml(isTh ? "ปิด" : "Close")}</button>
    </div>
  </div>

  <div class="page">
    <div class="header">
      <div class="brand">
        <img src="${cirrusLogo}" alt="Cirrus Group" />
        <div>
          <div class="title">${escapeHtml(isTh ? "รายงานสรุปผลการปฏิบัติงานช่างภาคสนาม" : "FIELD SERVICE REPORTS SUMMARY")}</div>
          <div class="sub">Cirrus Group · Ship Repair Operations Portal</div>
        </div>
      </div>
      <div class="sub">${escapeHtml(isTh ? "พิมพ์เมื่อ" : "Generated")}: ${escapeHtml(generatedAt)}</div>
    </div>

    <div class="kpis">
      <div class="kpi"><div class="kpi-label">${escapeHtml(isTh ? "ทั้งหมด" : "Total Reports")}</div><div class="kpi-val">${rows.length}</div></div>
      <div class="kpi"><div class="kpi-label">${escapeHtml(isTh ? "อนุมัติแล้ว" : "Approved")}</div><div class="kpi-val" style="color:#047857;">${approvedCount}</div></div>
      <div class="kpi"><div class="kpi-label">${escapeHtml(isTh ? "รอตรวจอนุมัติ" : "Pending Review")}</div><div class="kpi-val" style="color:#1d4ed8;">${pendingCount}</div></div>
      <div class="kpi"><div class="kpi-label">${escapeHtml(isTh ? "รอแก้ไข (Draft)" : "Revision")}</div><div class="kpi-val" style="color:#b45309;">${draftCount}</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="center">#</th>
          <th>${escapeHtml(isTh ? "วันที่" : "Date")}</th>
          <th>${escapeHtml(isTh ? "รหัสงาน" : "Job Code")}</th>
          <th>${escapeHtml(isTh ? "ช่าง" : "Technician")}</th>
          <th>${escapeHtml(isTh ? "เรือ" : "Vessel")}</th>
          <th>${escapeHtml(isTh ? "ประเภท" : "Type")}</th>
          <th class="right">${escapeHtml(isTh ? "ชม." : "Hrs")}</th>
          <th>${escapeHtml(isTh ? "สถานะ" : "Status")}</th>
          <th>${escapeHtml(isTh ? "สรุปรายงาน" : "Summary")}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

export function downloadFieldReportsCsv(
  rows: FieldReportSummaryRow[],
  lang: "th" | "en",
): void {
  const isTh = lang === "th";
  const headers = isTh
    ? ["วันที่", "รหัสงาน", "ช่าง", "เรือ", "ประเภทงาน", "ชั่วโมงทำงาน", "สถานะ", "สรุปรายงาน", "ปัญหาที่พบ", "ข้อเสนอแนะ"]
    : ["Date", "Job Code", "Technician", "Vessel", "Work Type", "Hours", "Status", "Summary", "Issues", "Recommendations"];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.date,
        r.jobCode,
        r.technicianName,
        r.vesselName,
        r.workType,
        r.hoursWorked,
        getStatusLabel(r.status, lang).label,
        r.summary,
        r.issues,
        r.recommendations,
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateStamp = toLocalDateKey(new Date().toISOString());
  a.href = url;
  a.download = `field-reports-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
