import type { AnalyticsResponse } from '../../shared/types';
import { currency, formatDate, number, percent } from './format';

export interface ReportPayload {
  analytics: AnalyticsResponse;
  businessName: string;
  isDemo: boolean;
}

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const round = (n: number | null, digits = 2): string => (n === null || Number.isNaN(n) ? '' : n.toFixed(digits));

export function exportCampaignsCSV({ analytics }: ReportPayload): void {
  const header = [
    'Campaign',
    'Channel',
    'Status',
    'Budget (USD)',
    'Spend in period (USD)',
    'Leads',
    'Conversions',
    'Conversion Rate (%)',
    'Cost Per Lead (USD)',
    'CAC (USD)',
    'Attributed Revenue (USD)',
    'ROI (%)',
  ];
  const rows = analytics.campaigns.map((c) => [
    c.name,
    c.channel,
    c.status,
    round(c.budget),
    round(c.spend),
    c.leads,
    c.conversions,
    round(c.conversionRate),
    round(c.costPerLead),
    round(c.cac),
    round(c.revenue),
    round(c.roi),
  ]);

  const lines = [header, ...rows].map((r) => r.map(csvCell).join(','));
  const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `MarketPilot_campaigns_${analytics.from}_to_${analytics.to}.csv`);
}

type Doc = any;

function truncate(s: string, len: number): string {
  return s.length > len ? `${s.slice(0, len - 1)}…` : s;
}

function drawBarChart(doc: Doc, startY: number, title: string, items: { label: string; value: number }[], color: [number, number, number], formatter: (n: number) => string): number {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;
  const rowH = 15;
  const headerH = 24;
  const total = headerH + Math.max(1, items.length) * rowH + 8;
  let y = startY;
  if (y + total > pageH - 60) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(17, 24, 39);
  doc.text(title, margin, y);
  y += 14;

  if (items.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text('No data for this period.', margin, y + 4);
    return y + 20;
  }

  const max = Math.max(...items.map((i) => i.value), 0);
  const labelW = 128;
  const valueW = 72;
  const barX = margin + labelW;
  const trackW = pageW - margin * 2 - labelW - valueW;

  for (const item of items) {
    doc.setFillColor(241, 245, 249);
    doc.rect(barX, y, trackW, 9, 'F');
    if (max > 0) {
      const w = Math.max(item.value > 0 ? 2 : 0, (item.value / max) * trackW);
      doc.setFillColor(color[0], color[1], color[2]);
      doc.rect(barX, y, w, 9, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 65, 81);
    doc.text(truncate(item.label, 27), margin, y + 7);
    doc.setTextColor(17, 24, 39);
    doc.text(formatter(item.value), pageW - margin, y + 7, { align: 'right' });
    y += rowH;
  }
  return y + 10;
}

export async function exportReportPDF({ analytics, businessName, isDemo }: ReportPayload): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }) as Doc;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;
  const m = analytics.metrics;

  const navy: [number, number, number] = [17, 24, 39];
  const royal: [number, number, number] = [37, 99, 235];
  const teal: [number, number, number] = [20, 184, 166];
  const slate: [number, number, number] = [100, 116, 139];

  /* Header band */
  doc.setFillColor(navy[0], navy[1], navy[2]);
  doc.rect(0, 0, pageW, 88, 'F');
  doc.setFillColor(teal[0], teal[1], teal[2]);
  doc.rect(0, 85, pageW, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MarketPilot', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(203, 213, 225);
  doc.text('Campaign Performance Report', margin, 53);
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`${formatDate(analytics.from, 'long')} – ${formatDate(analytics.to, 'long')}`, pageW - margin, 34, { align: 'right' });
  doc.text('Smarter Marketing. Clearer Results.', pageW - margin, 50, { align: 'right' });

  let y = 110;
  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(businessName, margin, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const generated = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  doc.text(
    `Prepared for: ${businessName}  ·  Generated: ${generated}  ·  Campaigns in report: ${analytics.campaigns.length}`,
    margin,
    y
  );
  y += 14;
  if (isDemo) {
    doc.setFillColor(254, 243, 199);
    doc.rect(margin, y - 2, pageW - margin * 2, 18, 'F');
    doc.setTextColor(146, 64, 14);
    doc.setFontSize(8);
    doc.text('Sample data: the figures in this report are fictional demo data for Northstar Creative Studio.', margin + 6, y + 10);
    y += 26;
  } else {
    y += 6;
  }

  const baseTable = {
    margin: { left: margin, right: margin },
    theme: 'grid' as const,
    headStyles: { fillColor: royal, textColor: 255, fontSize: 8, fontStyle: 'bold' as const, cellPadding: 5 },
    bodyStyles: { fontSize: 8, textColor: [31, 41, 55] as [number, number, number], cellPadding: 5 },
    alternateRowStyles: { fillColor: [249, 250, 251] as [number, number, number] },
  };

  const sectionTitle = (text: string) => {
    if (y + 60 > pageH - 60) {
      doc.addPage();
      y = 50;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(text, margin, y);
    y += 8;
  };

  /* Performance summary */
  sectionTitle('Performance summary');
  autoTable(doc, {
    ...baseTable,
    startY: y,
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Total campaign spend', currency(m.totalSpend, 2), 'Total leads', number(m.totalLeads)],
      ['Total conversions', number(m.totalConversions), 'Conversion rate', percent(m.conversionRate)],
      ['Cost per lead', currency(m.costPerLead, 2), 'Customer acquisition cost', m.cac === null ? 'Not available (no conversions)' : currency(m.cac, 2)],
      ['Attributed revenue', currency(m.totalRevenue, 2), 'Return on investment', percent(m.roi)],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 128 }, 2: { fontStyle: 'bold', cellWidth: 148 } },
  });
  y = doc.lastAutoTable.finalY + 20;

  /* Budget summary */
  const totalBudget = analytics.campaigns.reduce((s, c) => s + c.budget, 0);
  const overBudget = analytics.campaigns.filter((c) => c.budget > 0 && c.spend > c.budget);
  sectionTitle('Budget summary');
  autoTable(doc, {
    ...baseTable,
    startY: y,
    head: [['Item', 'Amount']],
    body: [
      ['Total allocated budget (selected campaigns)', currency(totalBudget, 2)],
      ['Spend in reporting period', currency(m.totalSpend, 2)],
      ['Remaining budget (allocation minus period spend)', currency(totalBudget - m.totalSpend, 2)],
      ['Campaigns over budget in period', overBudget.length === 0 ? 'None' : `${overBudget.length}: ${overBudget.map((c) => c.name).join(', ')}`],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 260 } },
  });
  y = doc.lastAutoTable.finalY + 20;

  /* Campaign performance table */
  sectionTitle('Campaign performance');
  autoTable(doc, {
    ...baseTable,
    startY: y,
    head: [['Campaign', 'Channel', 'Status', 'Budget', 'Spend', 'Leads', 'Conv.', 'Conv. rate', 'CPL', 'ROI']],
    body: analytics.campaigns.map((c) => [
      c.name,
      c.channel,
      c.status,
      currency(c.budget),
      currency(c.spend),
      number(c.leads),
      number(c.conversions),
      percent(c.conversionRate),
      currency(c.costPerLead, 2),
      percent(c.roi),
    ]),
    styles: { ...baseTable.bodyStyles, fontSize: 7, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { ...baseTable.headStyles, fontSize: 7, cellPadding: 4 },
    columnStyles: { 0: { cellWidth: 112 }, 1: { cellWidth: 62 }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
  });
  y = doc.lastAutoTable.finalY + 20;

  /* Channel comparison */
  sectionTitle('Channel comparison');
  autoTable(doc, {
    ...baseTable,
    startY: y,
    head: [['Channel', 'Campaigns', 'Spend', 'Share', 'Leads', 'Conversions', 'Conv. rate', 'Revenue', 'ROI']],
    body: analytics.channels.map((c) => [
      c.name,
      String(c.campaignCount),
      currency(c.spend),
      percent(c.shareOfSpend),
      number(c.leads),
      number(c.conversions),
      percent(c.conversionRate),
      currency(c.revenue),
      percent(c.roi),
    ]),
  });
  y = doc.lastAutoTable.finalY + 20;

  /* Key performance charts */
  if (y + 80 > pageH - 60) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text('Key performance charts', margin, y);
  y += 20;

  y = drawBarChart(
    doc,
    y,
    'Leads generated by campaign',
    analytics.campaigns.map((c) => ({ label: c.name, value: c.leads })),
    teal,
    (n) => number(n)
  );
  y = drawBarChart(
    doc,
    y,
    'Attributed revenue by campaign (USD)',
    analytics.campaigns.map((c) => ({ label: c.name, value: c.revenue })),
    royal,
    (n) => currency(n)
  );
  drawBarChart(
    doc,
    y,
    'Marketing spend by channel (USD)',
    analytics.channels.map((c) => ({ label: c.name, value: c.spend })),
    slate,
    (n) => currency(n)
  );

  /* Footer on every page */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 40, pageW - margin, pageH - 40);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('MarketPilot — Smarter Marketing. Clearer Results.', margin, pageH - 26);
    doc.text('Spend, revenue and results are manually entered or estimated values.', pageW / 2, pageH - 26, { align: 'center' });
    doc.text(`Page ${i} of ${pages}`, pageW - margin, pageH - 26, { align: 'right' });
  }

  doc.save(`MarketPilot_Report_${analytics.from}_to_${analytics.to}.pdf`);
}
