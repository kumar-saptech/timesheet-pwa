import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { Member, Ticket, TimeLog, DropdownOption } from '../types/database';
import { getDaysInMonth, getMonthlyEstimatedHours, isWeekOff, MONTH_NAMES } from './dateUtils';

function colToLetter(col: number): string {
  let letter = '';
  let n = col;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
};

/**
 * Generates the 6-tab Monthly Timesheet .xlsx workbook directly in the browser.
 * Columns: A-I (metadata), J-AN (days 01-31), AO (Total = col 41).
 */
export async function exportMonthlyTimesheetExcel(
  year: number,
  month: number,
  members: Member[],
  tickets: Ticket[],
  logs: TimeLog[]
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Timesheet PWA';
  wb.created = new Date();

  const daysInMonth = getDaysInMonth(year, month);
  const estimatedHours = getMonthlyEstimatedHours(year, month);
  const monthLabel = `${MONTH_NAMES[month - 1].toUpperCase()} ${year}`;

  // Fetch optional company logo once
  let logoImageId: number | null = null;
  try {
    // const res = await fetch('/logo.png');
    const res = await fetch( '${import.meta.env.BASE_URL}logo.png' );
    if (res.ok && res.headers.get('content-type')?.includes('image')) {
      const buffer = await res.arrayBuffer();
      logoImageId = wb.addImage({ buffer, extension: 'png' });
    }
  } catch {
    // Gracefully skip if /logo.png is missing
  }

  const ticketMap = new Map(tickets.map((t) => [t.id, t]));
  const sortedMembers = [...members]
    .filter((m) => m.is_active)
    .sort((a, b) => a.tab_order - b.tab_order);

  for (const member of sortedMembers) {
    const sheetName = member.name.replace(/[\\/*?:[\]]/g, '').slice(0, 31);
    const ws = wb.addWorksheet(sheetName, {
      views: [{ state: 'frozen', xSplit: 9, ySplit: 6, topLeftCell: 'J7' }],
    });

    // Column widths
    const widths = [
      6, 16, 16, 15, 13, 14, 34, 13, 13, // A-I
      ...Array(31).fill(5.5),            // J-AN (01-31)
      9,                                 // AO (Total)
    ];
    widths.forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });

    // Rows 1-3: Logo + Title Banner
    ws.getRow(1).height = 22;
    ws.getRow(2).height = 22;
    ws.getRow(3).height = 22;

    if (logoImageId !== null) {
      ws.addImage(logoImageId, {
        tl: { col: 0, row: 0 },
        ext: { width: 140, height: 55 },
      });
    }

    ws.mergeCells('D1:AO3');
    const titleCell = ws.getCell('D1');
    titleCell.value = 'MONTHLY TIMESHEET REPORT';
    titleCell.font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FF1F4E78' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // Row 4: Yellow Banners (#FFEB9C)
    ws.getRow(4).height = 22;
    ws.mergeCells('A4:I4');
    const resCell = ws.getCell('A4');
    resCell.value = `Resource Name: ${member.name}`;
    resCell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
    resCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB9C' } };
    resCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    ws.mergeCells('J4:AO4');
    const estCell = ws.getCell('J4');
    estCell.value = `Total Estimated Hours: ${estimatedHours} hrs (${estimatedHours / 8} working days × 8 hrs)`;
    estCell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
    estCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB9C' } };
    estCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // Row 5: Dark Blue (#1F4E78) Month/Year Banner
    ws.getRow(5).height = 22;
    ws.mergeCells('A5:AO5');
    const monthCell = ws.getCell('A5');
    monthCell.value = monthLabel;
    monthCell.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    monthCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    monthCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // Row 6: Column Headers
    const headerRow = ws.getRow(6);
    headerRow.height = 26;
    const baseHeaders = [
      'S.No.', 'Client', 'Module', 'Task', 'Created Date',
      'Ticket No.', 'Description', 'Status', 'Closed Date',
    ];
    baseHeaders.forEach((text, i) => {
      const c = headerRow.getCell(i + 1);
      c.value = text;
      c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F75B5' } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = THIN_BORDER;
    });

    for (let d = 1; d <= 31; d++) {
      const c = headerRow.getCell(9 + d);
      c.value = String(d).padStart(2, '0');
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.border = THIN_BORDER;
      if (d > daysInMonth) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
        c.font = { bold: true, size: 10, color: { argb: 'FF7F7F7F' } };
      } else if (isWeekOff(year, month, d)) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        c.font = { bold: true, size: 10, color: { argb: 'FF006100' } };
      } else {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F75B5' } };
        c.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      }
    }

    const totalHdr = headerRow.getCell(41); // AO6
    totalHdr.value = 'Total';
    totalHdr.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    totalHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    totalHdr.alignment = { vertical: 'middle', horizontal: 'center' };
    totalHdr.border = THIN_BORDER;

    // Group member's logs by ticket_id
    const memberLogs = logs.filter((l) => l.member_id === member.id && Number(l.hours) > 0);
    const byTicket = new Map<string, Map<number, number>>();
    for (const l of memberLogs) {
      const dayNum = parseInt(l.work_date.split('-')[2], 10);
      if (!byTicket.has(l.ticket_id)) byTicket.set(l.ticket_id, new Map());
      byTicket.get(l.ticket_id)!.set(dayNum, Number(l.hours));
    }

    const ticketIds = Array.from(byTicket.keys());
    const rowCount = Math.max(ticketIds.length, 1); // keep at least 1 row for clean merges
    const firstDataRow = 7;
    const lastDataRow = firstDataRow + rowCount - 1;

    for (let idx = 0; idx < rowCount; idx++) {
      const rNum = firstDataRow + idx;
      const row = ws.getRow(rNum);
      row.height = 22;

      const tId = ticketIds[idx];
      const ticket = tId ? ticketMap.get(tId) : undefined;
      const dayHours = tId ? byTicket.get(tId) : undefined;

      const metaValues = ticket
        ? [
            idx + 1,
            ticket.client,
            ticket.module,
            ticket.task,
            ticket.created_date,
            ticket.ticket_no,
            ticket.description,
            ticket.status,
            ticket.closed_date ?? '',
          ]
        : [1, '', '', '', '', '', 'No time logged this month', '', ''];

      metaValues.forEach((val, i) => {
        const c = row.getCell(i + 1);
        c.value = val;
        c.font = { size: 10 };
        c.alignment = {
          vertical: 'middle',
          horizontal: i === 0 || i === 4 || i === 5 || i === 7 || i === 8 ? 'center' : 'left',
          wrapText: i === 6,
        };
        c.border = THIN_BORDER;
      });

      for (let d = 1; d <= 31; d++) {
        const c = row.getCell(9 + d);
        c.border = THIN_BORDER;
        if (d > daysInMonth) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
        } else if (!isWeekOff(year, month, d)) {
          const hrs = dayHours?.get(d);
          if (hrs !== undefined && hrs > 0) {
            c.value = hrs;
            c.numFmt = '0.0';
          }
          c.alignment = { vertical: 'middle', horizontal: 'center' };
          c.font = { size: 10 };
        }
      }

      // AO: Horizontal SUM formula =SUM(J{r}:AN{r})
      const totCell = row.getCell(41);
      totCell.value = { formula: `SUM(J${rNum}:AN${rNum})` };
      totCell.numFmt = '0.0';
      totCell.font = { bold: true, size: 10 };
      totCell.alignment = { vertical: 'middle', horizontal: 'center' };
      totCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
      totCell.border = THIN_BORDER;
    }

    // Vertically merged green WEEK OFF columns (rotated 90°) for Fridays & Saturdays
    for (let d = 1; d <= daysInMonth; d++) {
      if (isWeekOff(year, month, d)) {
        const colIdx = 9 + d;
        if (lastDataRow > firstDataRow) {
          ws.mergeCells(firstDataRow, colIdx, lastDataRow, colIdx);
        }
        const woCell = ws.getCell(firstDataRow, colIdx);
        woCell.value = 'WEEK OFF';
        woCell.font = { bold: true, size: 9, color: { argb: 'FF006100' } };
        woCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        woCell.alignment = { vertical: 'middle', horizontal: 'center', textRotation: 90 };
        woCell.border = THIN_BORDER;
      }
    }

    // Bottom Grand Total Row
    const grandRowNum = lastDataRow + 1;
    const grandRow = ws.getRow(grandRowNum);
    grandRow.height = 24;

    ws.mergeCells(`A${grandRowNum}:I${grandRowNum}`);
    const gtLabel = grandRow.getCell(1);
    gtLabel.value = 'GRAND TOTAL';
    gtLabel.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    gtLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    gtLabel.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
    gtLabel.border = THIN_BORDER;

    for (let d = 1; d <= 31; d++) {
      const colIdx = 9 + d;
      const colLetter = colToLetter(colIdx);
      const c = grandRow.getCell(colIdx);
      c.border = THIN_BORDER;

      if (d > daysInMonth) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
      } else if (isWeekOff(year, month, d)) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
      } else {
        c.value = { formula: `SUM(${colLetter}${firstDataRow}:${colLetter}${lastDataRow})` };
        c.numFmt = '0.0';
        c.font = { bold: true, size: 10 };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
        c.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    }

    const grandTotalCell = grandRow.getCell(41); // AO
    grandTotalCell.value = { formula: `SUM(AO${firstDataRow}:AO${lastDataRow})` };
    grandTotalCell.numFmt = '0.0';
    grandTotalCell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    grandTotalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    grandTotalCell.alignment = { vertical: 'middle', horizontal: 'center' };
    grandTotalCell.border = THIN_BORDER;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `Monthly_Timesheet_${year}_${String(month).padStart(2, '0')}.xlsx`);
}

export interface IncidentReportRow {
  ticket_no: string;
  client: string;
  module: string;
  task: string;
  description: string;
  status: string;
  created_date: string;
  closed_date: string;
  total_hours: number;
  resources: string;
}

export async function exportIncidentReportExcel(rows: IncidentReportRow[]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Incident Report');

  ws.columns = [
    { header: 'Ticket No.', key: 'ticket_no', width: 15 },
    { header: 'Client', key: 'client', width: 18 },
    { header: 'Module', key: 'module', width: 16 },
    { header: 'Task', key: 'task', width: 16 },
    { header: 'Description', key: 'description', width: 38 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Created Date', key: 'created_date', width: 14 },
    { header: 'Closed Date', key: 'closed_date', width: 14 },
    { header: 'Total Hours', key: 'total_hours', width: 14 },
    { header: 'Resources Worked', key: 'resources', width: 30 },
  ];

  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  rows.forEach((r) => ws.addRow(r));
  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Incident_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
}

export function exportIncidentReportCsv(rows: IncidentReportRow[]) {
  const csv = toCsv(rows as unknown as Record<string, unknown>[]);
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `Incident_Report_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

/** Supabase Free Tier safety net: dumps all 4 tables into a single timestamped .zip */
export async function exportFullDatabaseBackupZip(data: {
  members: Member[];
  dropdown_options: DropdownOption[];
  ticket_master: Ticket[];
  time_logs: TimeLog[];
}) {
  const zip = new JSZip();
  zip.file('members.csv', toCsv(data.members as unknown as Record<string, unknown>[]));
  zip.file('dropdown_options.csv', toCsv(data.dropdown_options as unknown as Record<string, unknown>[]));
  zip.file('ticket_master.csv', toCsv(data.ticket_master as unknown as Record<string, unknown>[]));
  zip.file('time_logs.csv', toCsv(data.time_logs as unknown as Record<string, unknown>[]));

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `Supabase_Backup_${new Date().toISOString().slice(0, 10)}.zip`);
}