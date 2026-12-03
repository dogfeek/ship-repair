import { parseTechnicianReportDescription, type TechnicianReport } from "@/api/project-qc.ts";
import { fetchAuthenticatedImageAsDataUrl } from "@/lib/authenticated-file.ts";

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type HandoverPrintCrewRow = {
  technicianName: string;
  employeeCode: string;
  roleTitle: string;
  jobCode: string;
  date: string;
  startTime: string;
  endTime: string;
  hours: number;
  hasReport: boolean;
};

export type HandoverPrintData = {
  lang: "th" | "en";
  vesselName: string;
  projectName: string;
  portName?: string | null;
  workOrderNumber: string;
  workOrderTitle: string;
  workOrderDescription?: string | null;
  status: string;
  priority: string;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  crew: HandoverPrintCrewRow[];
  reports: TechnicianReport[];
};

export async function openWorkOrderHandoverPrint(data: HandoverPrintData): Promise<boolean> {
  const win = window.open("", "_blank", "width=960,height=900");
  if (!win) return false;

  const isTh = data.lang === "th";
  if (win.closed) return false;
  win.document.open();
  win.document.write(
    `<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#334155;">${
      isTh ? "กำลังเตรียมเอกสารและโหลดรูปภาพสำหรับพิมพ์..." : "Preparing handover document & loading photos..."
    }</body></html>`,
  );
  win.document.close();

  const uniquePhotoUrls = Array.from(
    new Set(data.reports.flatMap((rep) => rep.photoUrls ?? []).filter(Boolean)),
  );
  const resolvedPairs = await Promise.all(
    uniquePhotoUrls.map(async (u) => [u, await fetchAuthenticatedImageAsDataUrl(u)] as const),
  );
  const photoMap = new Map(resolvedPairs);
  const generatedAt = new Date().toLocaleString(isTh ? "th-TH" : "en-US");

  const crewRowsHtml =
    data.crew.length > 0
      ? data.crew
          .map(
            (c, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(c.technicianName)}</strong><br/><span class="muted">#${escapeHtml(c.employeeCode)} · ${escapeHtml(c.roleTitle)}</span></td>
            <td class="mono">${escapeHtml(c.jobCode)}</td>
            <td class="mono">${escapeHtml(c.date.slice(0, 10))} (${escapeHtml(c.startTime)}-${escapeHtml(c.endTime)})</td>
            <td class="mono right">${escapeHtml(c.hours)} hrs</td>
            <td>${c.hasReport ? (isTh ? "ส่งรายงานแล้ว" : "Submitted") : (isTh ? "รอรายงาน" : "Pending")}</td>
          </tr>`,
          )
          .join("")
      : `<tr><td colspan="6" class="center muted">${isTh ? "ยังไม่มีการมอบหมายช่าง" : "No crew assigned"}</td></tr>`;

  const reportsHtml =
    data.reports.length > 0
      ? data.reports
          .map((rep) => {
            const parsed = parseTechnicianReportDescription(rep.workDescription || "");
            const photosHtml =
              rep.photoUrls && rep.photoUrls.length > 0
                ? `<div class="photos">${rep.photoUrls
                    .map((u) => `<img src="${escapeHtml(photoMap.get(u) ?? u)}" alt="Photo" />`)
                    .join("")}</div>`
                : "";
            return `
            <div class="report-card">
              <div class="report-head">
                <strong>${escapeHtml(rep.technicianName || "Technician")}</strong>
                <span class="mono muted">${escapeHtml((rep.createdAt || rep.date || "").slice(0, 16).replace("T", " "))}${
                  rep.lateMinutes ? ` · Late ${escapeHtml(rep.lateMinutes)} min` : ""
                }</span>
              </div>
              <p class="report-body">${escapeHtml(parsed.summary || rep.workDescription)}</p>
              ${parsed.issues ? `<div class="box box-warn"><strong>${isTh ? "ปัญหาที่พบ:" : "Issues:"}</strong> ${escapeHtml(parsed.issues)}</div>` : ""}
              ${parsed.recommendations ? `<div class="box box-info"><strong>${isTh ? "ข้อเสนอแนะ:" : "Recommendations:"}</strong> ${escapeHtml(parsed.recommendations)}</div>` : ""}
              ${photosHtml}
            </div>`;
          })
          .join("")
      : `<p class="muted">${isTh ? "ยังไม่มีรายงานผลการทำงานจากช่าง" : "No technician field reports recorded"}</p>`;

  const html = `<!DOCTYPE html>
<html lang="${isTh ? "th" : "en"}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(data.workOrderNumber)} - ${escapeHtml(data.workOrderTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "IBM Plex Sans Thai", "Segoe UI", Tahoma, sans-serif; color: #0b1b33; margin: 0; font-size: 12px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0b1b33; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 18px; font-weight: 700; color: #0b1b33; }
    .sub { font-size: 11px; color: #4a5a73; }
    .wo-badge { background: #ecfdfb; border: 1px solid #0f766e; color: #0f766e; padding: 3px 8px; border-radius: 4px; font-weight: 700; font-family: monospace; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: #0b1b33; border-left: 3px solid #0f766e; padding-left: 8px; margin: 16px 0 8px; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; background: #f8fafc; border: 1px solid #dde2e9; border-radius: 6px; padding: 10px 12px; }
    .meta-item label { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .meta-item span { font-weight: 600; color: #0b1b33; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #dde2e9; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; font-weight: 700; }
    .mono { font-family: ui-monospace, monospace; font-size: 11px; }
    .right { text-align: right; }
    .center { text-align: center; }
    .muted { color: #64748b; font-size: 11px; }
    .report-card { border: 1px solid #dde2e9; border-radius: 6px; padding: 10px; margin-bottom: 10px; page-break-inside: avoid; }
    .report-head { display: flex; justify-content: space-between; margin-bottom: 6px; border-bottom: 1px solid #eef1f5; padding-bottom: 4px; }
    .report-body { margin: 4px 0; white-space: pre-wrap; }
    .box { margin-top: 6px; padding: 6px 8px; border-radius: 4px; font-size: 11.5px; }
    .box-warn { background: #fffbeb; border: 1px solid #fde68a; color: #78350f; }
    .box-info { background: #f0f9ff; border: 1px solid #bae6fd; color: #0c4a6e; }
    .photos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .photos img { width: 96px; height: 72px; object-fit: cover; border-radius: 4px; border: 1px solid #cbd5e1; }
    .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 28px; page-break-inside: avoid; }
    .sign-box { border-top: 1px solid #94a3b8; padding-top: 6px; text-align: center; font-size: 11px; color: #475569; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">CIRRUS MARINE EMS — ${isTh ? "ใบสรุปงานซ่อมบำรุงเรือ" : "Ship Repair Job Summary"}</div>
      <div class="sub">${isTh ? "วันที่พิมพ์:" : "Printed:"} ${escapeHtml(generatedAt)}</div>
    </div>
    <div class="wo-badge">#${escapeHtml(data.workOrderNumber)}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-item"><label>${isTh ? "ชื่อเรือ / โครงการ" : "Vessel / Project"}</label><span>${escapeHtml(data.vesselName)} · ${escapeHtml(data.projectName)}</span></div>
    <div class="meta-item"><label>${isTh ? "ท่าเทียบเรือ" : "Port / Berth"}</label><span>${escapeHtml(data.portName || "—")}</span></div>
    <div class="meta-item"><label>${isTh ? "ชื่องาน" : "Work Order Title"}</label><span>${escapeHtml(data.workOrderTitle)}</span></div>
    <div class="meta-item"><label>${isTh ? "กำหนดการ / สถานะ" : "Schedule / Status"}</label><span>${escapeHtml((data.scheduleStart || "").slice(0, 10))} → ${escapeHtml((data.scheduleEnd || "").slice(0, 10))} (${escapeHtml(data.status)})</span></div>
  </div>

  ${data.workOrderDescription ? `<h2>${isTh ? "ขอบเขตงาน" : "Scope of Work"}</h2><p style="white-space:pre-wrap;">${escapeHtml(data.workOrderDescription)}</p>` : ""}

  <h2>${isTh ? "ทีมช่างที่รับผิดชอบ" : "Assigned Crew"}</h2>
  <table>
    <thead>
      <tr>
        <th style="width:32px;">#</th>
        <th>${isTh ? "ชื่อช่าง" : "Technician"}</th>
        <th>Job Code</th>
        <th>${isTh ? "วันที่ / กะเวลา" : "Date / Shift"}</th>
        <th class="right">${isTh ? "ชั่วโมง" : "Hours"}</th>
        <th>${isTh ? "สถานะรายงาน" : "Report"}</th>
      </tr>
    </thead>
    <tbody>${crewRowsHtml}</tbody>
  </table>

  <h2>${isTh ? "รายงานผลการทำงานจากหน้างาน" : "Field Technician Reports"}</h2>
  ${reportsHtml}

  <div class="sign-grid">
    <div class="sign-box">${isTh ? "หัวหน้าช่าง / ผู้ปฏิบัติงาน" : "Lead Technician"}<br/>${isTh ? "วันที่ ____/____/______" : "Date ____/____/______"}</div>
    <div class="sign-box">${isTh ? "วิศวกรโครงการ / ผู้ตรวจรับ" : "Project Engineer"}<br/>${isTh ? "วันที่ ____/____/______" : "Date ____/____/______"}</div>
    <div class="sign-box">${isTh ? "ตัวแทนเจ้าของเรือ / ลูกค้า" : "Vessel Owner / Client"}<br/>${isTh ? "วันที่ ____/____/______" : "Date ____/____/______"}</div>
  </div>

  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`;

  if (win.closed) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
