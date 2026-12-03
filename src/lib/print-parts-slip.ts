import type { JobPart } from "@/api/job-parts.ts";

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function openPartsRequisitionPrint(data: {
  lang: "th" | "en";
  vesselName: string;
  projectName: string;
  workOrderNumber: string;
  workOrderTitle: string;
  parts: JobPart[];
}): boolean {
  const win = window.open("", "_blank", "width=960,height=900");
  if (!win) return false;

  const isTh = data.lang === "th";
  const generatedAt = new Date().toLocaleString(isTh ? "th-TH" : "en-US");
  const activeParts = data.parts.filter((p) => p.status !== "cancelled");
  const totalCost = activeParts.reduce((sum, p) => sum + (Number(p.totalCost) || 0), 0);

  const rowsHtml =
    activeParts.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px;">${
          isTh ? "ยังไม่มีรายการอะไหล่ในใบสั่งงานนี้" : "No parts in this work order"
        }</td></tr>`
      : activeParts
          .map(
            (p, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td style="font-family:monospace;">${escapeHtml(p.partNo || "—")}</td>
            <td><strong>${escapeHtml(p.partName)}</strong>${
              p.notes ? `<div style="font-size:11px;color:#64748b;">${escapeHtml(p.notes)}</div>` : ""
            }</td>
            <td style="text-align:center;">${escapeHtml(p.unit)}</td>
            <td style="text-align:right;font-family:monospace;">${Number(p.quantityRequested) || 0}</td>
            <td style="text-align:right;font-family:monospace;">${Number(p.quantityIssued) || 0}</td>
            <td style="text-align:right;font-family:monospace;">${Number(p.quantityUsed) || 0} / ${Number(p.quantityReturned) || 0}</td>
            <td style="text-align:right;font-family:monospace;">฿${(Number(p.totalCost) || 0).toLocaleString()}</td>
          </tr>`,
          )
          .join("");

  const html = `<!doctype html>
<html lang="${isTh ? "th" : "en"}">
<head>
  <meta charset="utf-8" />
  <title>REQ-${escapeHtml(data.workOrderNumber)} — Parts Requisition</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Tahoma, sans-serif; color: #0b1f3a; margin: 0; font-size: 13px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0b1f3a; padding-bottom: 12px; margin-bottom: 14px; }
    .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #0d9488; text-transform: uppercase; }
    h1 { margin: 4px 0 0; font-size: 20px; color: #0b1f3a; }
    .doc-no { font-family: monospace; font-size: 14px; font-weight: 700; background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; padding: 6px 10px; border-radius: 6px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; }
    .meta-item span { display: block; font-size: 10.5px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .meta-item strong { font-size: 13px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 8px; font-size: 12px; vertical-align: top; }
    th { background: #0b1f3a; color: #ffffff; font-weight: 600; text-align: left; }
    .total-row td { background: #f1f5f9; font-weight: 700; font-size: 13px; }
    .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 34px; }
    .sign-box { text-align: center; }
    .sign-line { border-top: 1px solid #64748b; padding-top: 6px; margin-top: 38px; font-size: 11.5px; color: #475569; }
    .footer { margin-top: 18px; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">CIRRUS MARINE · SHIP REPAIR OPERATIONS</div>
      <h1>${isTh ? "ใบขอเบิกพัสดุและอะไหล่ (Parts Requisition Slip)" : "Parts & Materials Requisition Slip"}</h1>
    </div>
    <div class="doc-no">REQ-${escapeHtml(data.workOrderNumber)}</div>
  </div>

  <div class="meta">
    <div class="meta-item"><span>${isTh ? "เรือ / โครงการ" : "Vessel / Project"}</span><strong>${escapeHtml(data.vesselName)} · ${escapeHtml(data.projectName)}</strong></div>
    <div class="meta-item"><span>${isTh ? "ใบสั่งงาน" : "Work Order"}</span><strong>#${escapeHtml(data.workOrderNumber)} — ${escapeHtml(data.workOrderTitle)}</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center;">#</th>
        <th style="width:110px;">${isTh ? "รหัสอะไหล่" : "Part No."}</th>
        <th>${isTh ? "รายการอะไหล่ / วัสดุ" : "Part / Material Description"}</th>
        <th style="width:65px;text-align:center;">${isTh ? "หน่วย" : "Unit"}</th>
        <th style="width:65px;text-align:right;">${isTh ? "ขอเบิก" : "Req."}</th>
        <th style="width:65px;text-align:right;">${isTh ? "จ่ายจริง" : "Issued"}</th>
        <th style="width:85px;text-align:right;">${isTh ? "ใช้ / คืน" : "Use/Ret"}</th>
        <th style="width:95px;text-align:right;">${isTh ? "มูลค่า" : "Cost"}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr class="total-row">
        <td colspan="7" style="text-align:right;">${isTh ? "รวมมูลค่าต้นทุนอะไหล่ (ไม่รวมรายการยกเลิก)" : "Total Parts Cost (excl. cancelled)"}</td>
        <td style="text-align:right;font-family:monospace;">฿${totalCost.toLocaleString()}</td>
      </tr>
    </tbody>
  </table>

  <div class="signs">
    <div class="sign-box"><div class="sign-line">${isTh ? "ผู้ขอเบิก (ช่าง / หัวหน้างาน)" : "Requested By"}</div></div>
    <div class="sign-box"><div class="sign-line">${isTh ? "เจ้าหน้าที่คลังสินค้า (ผู้จ่าย)" : "Issued By (Warehouse)"}</div></div>
    <div class="sign-box"><div class="sign-line">${isTh ? "ผู้อนุมัติ (Supervisor)" : "Approved By"}</div></div>
  </div>

  <div class="footer">
    <span>Cirrus EMS Ship Repair</span>
    <span>${isTh ? "พิมพ์เมื่อ:" : "Generated:"} ${escapeHtml(generatedAt)}</span>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
