import type { DailyLog, CollegeSettings, LeaveRecord } from '@/types';

const DEFAULT_COLLEGE_NAME = 'Gonna Institute of Information Technology and Sciences';
const DEFAULT_TAGLINE = 'Approved by AICTE, Affiliated to JNTUGV | Visakhapatnam, Andhra Pradesh';
const DEFAULT_LOGO_PATH = '/logo.png';

async function loadPdfTools() {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable };
}

async function loadExcelJS() {
  const mod = await import('exceljs');
  return mod.default;
}

/**
 * Load college logo into a PNG data URL with a crisp white badge background for PDF headers
 */
async function loadLogoBadgeDataUrl(logoUrl?: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const tryLoad = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });

  try {
    let img: HTMLImageElement;
    const primary = logoUrl && logoUrl.trim().length > 0 ? logoUrl.trim() : DEFAULT_LOGO_PATH;
    try {
      img = await tryLoad(primary);
    } catch {
      if (primary === DEFAULT_LOGO_PATH) return null;
      img = await tryLoad(DEFAULT_LOGO_PATH);
    }

    const size = 180;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const r = 24;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();

    const pad = 12;
    ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawPdfSignatureFooter(
  doc: any,
  pageWidth: number,
  pageHeight: number,
  currentLastY: number,
  collegeCode: string
) {
  let finalY = currentLastY + 18;
  if (finalY > pageHeight - 28) {
    doc.addPage();
    finalY = 30;
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.setDrawColor(203, 213, 225);

  const sigColWidth = (pageWidth - 28) / 3;
  doc.line(14, finalY, 14 + sigColWidth - 10, finalY);
  doc.text('Signature of Faculty', 14, finalY + 5);

  doc.line(14 + sigColWidth, finalY, 14 + 2 * sigColWidth - 10, finalY);
  doc.text('Head of the Department', 14 + sigColWidth, finalY + 5);

  doc.line(14 + 2 * sigColWidth, finalY, pageWidth - 14, finalY);
  doc.text('Principal / Academic Director', 14 + 2 * sigColWidth, finalY + 5);

  doc.setFontSize(6.5);
  doc.text(
    `Note: Certified computer-generated academic record from ${collegeCode} Faculty Daily Activity Register.`,
    pageWidth / 2,
    pageHeight - 8,
    { align: 'center' }
  );
}

/**
 * Generate Professional A4 PDF Report for Daily Logs
 */
export async function exportPDFReport(
  title: string,
  logs: DailyLog[],
  settings: CollegeSettings,
  departmentName?: string,
  facultyName?: string,
  isLandscape: boolean = false
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await loadLogoBadgeDataUrl(settings.logoUrl);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 10, 4, 18, 18);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((settings.collegeName || DEFAULT_COLLEGE_NAME).toUpperCase(), pageWidth / 2, 10, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(settings.tagline || DEFAULT_TAGLINE, pageWidth / 2, 16, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `${settings.collegeCode || 'GIITS'} FACULTY DAILY ACTIVITY REGISTER (FDAR) - ACADEMIC REPORT`,
    pageWidth / 2,
    22,
    { align: 'center' }
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(title.toUpperCase(), 14, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  let currentY = 40;
  doc.text(`Department: ${departmentName || 'All Departments'}`, 14, currentY);
  doc.text(
    `Academic Year: ${settings.academicYear} (${settings.currentSemester} Semester)`,
    14,
    currentY + 5
  );
  if (facultyName) {
    doc.text(`Faculty: ${facultyName}`, pageWidth / 2, currentY);
  }
  doc.text(
    `Generated On: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
    pageWidth / 2,
    currentY + 5
  );

  currentY += 12;

  const tableHead = isLandscape
    ? [['Date', 'Faculty Name', 'Dept', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'Status', 'Remarks']]
    : [['Date', 'Faculty', 'Period', 'Time', 'Actual Activity / Topic Covered', 'Class', 'Students', 'Status']];

  const tableBody: string[][] =
    logs.length === 0
      ? [
          isLandscape
            ? ['-', 'No records found for selected filters', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-']
            : ['-', 'No records found for selected filters', '-', '-', '-', '-', '-', '-'],
        ]
      : isLandscape
      ? logs.map((log) => [
          log.date,
          log.facultyName,
          log.departmentName?.split(' ')[0] || log.departmentId || '-',
          log.periods[0]?.actualActivity || '-',
          log.periods[1]?.actualActivity || '-',
          log.periods[2]?.actualActivity || '-',
          log.periods[3]?.actualActivity || '-',
          log.periods[4]?.actualActivity || '-',
          log.periods[5]?.actualActivity || '-',
          log.periods[6]?.actualActivity || '-',
          log.submissionStatus.replace(/_/g, ' ').toUpperCase(),
          log.approvalRemarks || log.returnRemarks || '-',
        ])
      : logs.flatMap((log) =>
          log.periods.map((p) => [
            log.date,
            log.facultyName,
            `P${p.periodNumber}`,
            `${p.startTime} - ${p.endTime}`,
            p.topicCovered
              ? `${p.actualActivity}: ${p.topicCovered}`
              : p.experimentTitle
              ? `${p.actualActivity}: ${p.experimentTitle}`
              : p.actualActivity || '-',
            p.section ? `${p.year}-${p.section}` : '-',
            p.studentsPresent !== undefined ? `${p.studentsPresent}/${p.totalStudents ?? 60}` : '-',
            p.status.replace(/_/g, ' ').toUpperCase(),
          ])
        );

  autoTable(doc, {
    startY: currentY,
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: 255,
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 7,
      textColor: [30, 41, 59],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14, bottom: 24 },
  });

  const lastY = (doc as any).lastAutoTable?.finalY ?? currentY + 20;
  drawPdfSignatureFooter(doc, pageWidth, pageHeight, lastY, settings.collegeCode || 'GIITS');

  const filename = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
}

/**
 * Generate Generic Tabular PDF Report for Aggregated Summaries (Workload, Subject, Compliance, etc.)
 */
export async function exportStructuredReportPDF(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  settings: CollegeSettings,
  departmentName?: string,
  dateRangeLabel?: string,
  isLandscape: boolean = false
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await loadLogoBadgeDataUrl(settings.logoUrl);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 10, 4, 18, 18);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((settings.collegeName || DEFAULT_COLLEGE_NAME).toUpperCase(), pageWidth / 2, 10, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(settings.tagline || DEFAULT_TAGLINE, pageWidth / 2, 16, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(219, 234, 254);
  doc.text(`${settings.collegeCode || 'GIITS'} ACADEMIC ANALYTICS & COMPLIANCE REPORT`, pageWidth / 2, 22, {
    align: 'center',
  });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11.5);
  doc.text(title.toUpperCase(), 14, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Department Scope: ${departmentName || 'All Departments'}`, 14, 40);
  doc.text(`Academic Year: ${settings.academicYear} (${settings.currentSemester})`, 14, 45);
  if (dateRangeLabel) {
    doc.text(`Period: ${dateRangeLabel}`, pageWidth / 2, 40);
  }
  doc.text(
    `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
    pageWidth / 2,
    45
  );

  const body =
    rows.length > 0
      ? rows.map((r) => r.map((v) => String(v)))
      : [headers.map((_, idx) => (idx === 0 ? 'No matching records' : '-'))];

  autoTable(doc, {
    startY: 52,
    head: [headers],
    body,
    theme: 'grid',
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [30, 41, 59],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14, bottom: 24 },
  });

  const lastY = (doc as any).lastAutoTable?.finalY ?? 70;
  drawPdfSignatureFooter(doc, pageWidth, pageHeight, lastY, settings.collegeCode || 'GIITS');

  const filename = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
}

/**
 * Generate Generic Excel Report for Aggregated Tables
 */
export async function exportStructuredReportExcel(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  settings: CollegeSettings
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${settings.collegeCode || 'GIITS'} FDAR Academic System`;
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Academic Report');
  const colLetter = String.fromCharCode(64 + Math.min(26, Math.max(1, headers.length)));

  worksheet.mergeCells(`A1:${colLetter}1`);
  const titleRow = worksheet.getCell('A1');
  titleRow.value = (settings.collegeName || DEFAULT_COLLEGE_NAME).toUpperCase();
  titleRow.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
  titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells(`A2:${colLetter}2`);
  const subTitle = worksheet.getCell('A2');
  subTitle.value = `${title} | Academic Year: ${settings.academicYear}`;
  subTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF2563EB' } };
  subTitle.alignment = { horizontal: 'center' };
  worksheet.getRow(2).height = 20;

  const headerRow = worksheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
  headerRow.height = 22;

  if (rows.length === 0) {
    worksheet.addRow(headers.map((_, idx) => (idx === 0 ? 'No matching records' : '-')));
  } else {
    rows.forEach((r) => {
      const row = worksheet.addRow(r);
      row.height = 20;
    });
  }

  worksheet.columns.forEach((column) => {
    let maxLength = 0;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 10;
      if (len > maxLength) maxLength = len;
    });
    column.width = Math.min(Math.max(maxLength + 3, 12), 42);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

/**
 * Generate Excel Report with Formatted Columns using ExcelJS
 */
export async function exportExcelReport(
  title: string,
  logs: DailyLog[],
  settings: CollegeSettings
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'GIITS FDAR Academic System';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Daily Activity Register');

  // 13 columns: A through M
  worksheet.mergeCells('A1:M1');
  const titleRow = worksheet.getCell('A1');
  titleRow.value = settings.collegeName.toUpperCase();
  titleRow.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
  titleRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells('A2:M2');
  const subTitle = worksheet.getCell('A2');
  subTitle.value = `${title} | Academic Year: ${settings.academicYear}`;
  subTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF2563EB' } };
  subTitle.alignment = { horizontal: 'center' };
  worksheet.getRow(2).height = 20;

  const headers = [
    'Date',
    'Faculty ID',
    'Faculty Name',
    'Department',
    'Period 1',
    'Period 2',
    'Period 3',
    'Period 4',
    'Period 5',
    'Period 6',
    'Period 7',
    'Submission Status',
    'HOD Remarks',
  ];

  const headerRow = worksheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2563EB' },
  };
  headerRow.height = 22;

  logs.forEach((log) => {
    const row = worksheet.addRow([
      log.date,
      log.employeeId,
      log.facultyName,
      log.departmentName,
      log.periods[0]?.actualActivity || '-',
      log.periods[1]?.actualActivity || '-',
      log.periods[2]?.actualActivity || '-',
      log.periods[3]?.actualActivity || '-',
      log.periods[4]?.actualActivity || '-',
      log.periods[5]?.actualActivity || '-',
      log.periods[6]?.actualActivity || '-',
      log.submissionStatus.replace(/_/g, ' ').toUpperCase(),
      log.approvalRemarks || log.returnRemarks || '-',
    ]);
    row.height = 20;
  });

  worksheet.columns.forEach((column) => {
    let maxLength = 0;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      if (cellLength > maxLength) {
        maxLength = cellLength;
      }
    });
    column.width = Math.min(Math.max(maxLength + 3, 12), 40);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

/**
 * Generate Professional A4 PDF Report for Total Leaves and On-Duty (OD)
 */
export async function exportDailyLeaveODReportPDF(
  targetDateOrRange: string,
  leaves: LeaveRecord[],
  settings?: CollegeSettings | null,
  departmentName?: string,
  principalName?: string
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await loadLogoBadgeDataUrl(settings?.logoUrl);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 10, 5, 18, 18);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((settings?.collegeName || DEFAULT_COLLEGE_NAME).toUpperCase(), pageWidth / 2, 10, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(settings?.tagline || DEFAULT_TAGLINE, pageWidth / 2, 16, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(253, 230, 138);
  doc.text(
    'OFFICE OF THE PRINCIPAL - FACULTY LEAVES & ON-DUTY (OD) REGISTER',
    pageWidth / 2,
    23,
    { align: 'center' }
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('CONSOLIDATED LEAVE & ON-DUTY (OD) REPORT', 14, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const currentY = 42;
  const isSingleDate = /^\d{4}-\d{2}-\d{2}$/.test(targetDateOrRange);
  const dateLabel = isSingleDate
    ? `${targetDateOrRange} (${new Date(targetDateOrRange + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' })})`
    : targetDateOrRange;

  doc.text(`Report Period: ${dateLabel}`, 14, currentY);
  doc.text(`Department Scope: ${departmentName || 'All Departments'}`, 14, currentY + 5);

  const totalLeaves = leaves.filter((l) => l.leaveType !== 'On Duty').length;
  const totalODs = leaves.filter((l) => l.leaveType === 'On Duty').length;
  const totalApproved = leaves.filter((l) => l.approvalStatus === 'approved').length;

  doc.text(
    `Total Entries: ${leaves.length} (Leaves: ${totalLeaves} | On-Duty: ${totalODs})`,
    pageWidth / 2,
    currentY
  );
  doc.text(
    `Officially Sanctioned: ${totalApproved} / ${leaves.length}`,
    pageWidth / 2,
    currentY + 5
  );

  const tableHead = [
    ['#', 'Faculty Name', 'Dept', 'Type', 'Session', 'Reason / Duty Details', 'Class Arrangement', 'Status', 'Card Ref'],
  ];
  const tableBody =
    leaves.length > 0
      ? leaves.map((rec, index) => [
          (index + 1).toString(),
          `${rec.facultyName}\n(${rec.employeeId || 'FAC'})`,
          rec.departmentName?.split(' ')[0] || rec.departmentId,
          rec.leaveType,
          rec.isHalfDay ? `Half Day (${rec.halfDaySession?.toUpperCase() || 'FN'})` : 'Full Day',
          rec.reason || '-',
          rec.substitutionArrangement || 'Not specified',
          rec.approvalStatus === 'approved'
            ? 'SANCTIONED'
            : rec.approvalStatus.replace(/_/g, ' ').toUpperCase(),
          rec.leaveCardNo || '-',
        ])
      : [['-', 'No faculty on leave or on-duty in this period', '-', '-', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: currentY + 12,
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [30, 41, 59],
      cellPadding: 2.5,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 32 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 36 },
      6: { cellWidth: 26 },
      7: { cellWidth: 18, halign: 'center' },
      8: { cellWidth: 18, halign: 'center' },
    },
    styles: { overflow: 'linebreak' },
    margin: { bottom: 28 },
  });

  let sigY = ((doc as any).lastAutoTable?.finalY ?? pageHeight - 40) + 16;
  if (sigY > pageHeight - 28) {
    doc.addPage();
    sigY = 30;
  }

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.text('Prepared by: Academic Section', 14, sigY);
  doc.text('Verified by: Head of Department(s)', pageWidth / 2 - 25, sigY);

  doc.setFont('helvetica', 'bold');
  doc.text(principalName || 'Principal', pageWidth - 55, sigY);
  doc.setFont('helvetica', 'normal');
  doc.text('Sanctioning Authority', pageWidth - 55, sigY + 4);

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Official FDAR Document • Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
    pageWidth / 2,
    pageHeight - 8,
    { align: 'center' }
  );

  doc.save(`Leaves_and_ODs_${targetDateOrRange.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

/**
 * Generate Excel Sheet for Total Leaves and On-Duty (OD)
 */
export async function exportDailyLeaveODReportExcel(
  targetDateOrRange: string,
  leaves: LeaveRecord[],
  settings?: CollegeSettings | null,
  departmentName?: string
): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const safeSheetName = `Leaves_OD_${targetDateOrRange}`.slice(0, 31).replace(/[*?:\\/[\]]/g, '_');
  const worksheet = workbook.addWorksheet(safeSheetName);

  worksheet.mergeCells('A1:L1');
  const mainTitle = worksheet.getCell('A1');
  mainTitle.value = (settings?.collegeName || DEFAULT_COLLEGE_NAME).toUpperCase();
  mainTitle.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  mainTitle.alignment = { horizontal: 'center', vertical: 'middle' };
  mainTitle.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells('A2:L2');
  const subTitle = worksheet.getCell('A2');
  subTitle.value = `OFFICE OF THE PRINCIPAL - FACULTY LEAVES & ON-DUTY (OD) REGISTER | Period: ${targetDateOrRange} | Scope: ${departmentName || 'All Departments'}`;
  subTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF2563EB' } };
  subTitle.alignment = { horizontal: 'center' };
  worksheet.getRow(2).height = 22;

  const headers = [
    'S.No',
    'Faculty Name',
    'Employee ID',
    'Department',
    'Designation',
    'Leave / OD Category',
    'Date / Session',
    'Reason / Official Duty',
    'Class Substitution Details',
    'Approval Status',
    'Leave Card / Sanction Ref',
    'Verified / Sanctioned By',
  ];

  const headerRow = worksheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2563EB' },
  };
  headerRow.height = 22;

  if (leaves.length === 0) {
    const emptyRow = worksheet.addRow([
      '-',
      'No faculty on leave or on-duty in this period',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
      '-',
    ]);
    emptyRow.height = 20;
  } else {
    leaves.forEach((rec, idx) => {
      const dateStr =
        rec.startDate === rec.endDate ? rec.startDate : `${rec.startDate} to ${rec.endDate}`;
      const sessionStr = rec.isHalfDay
        ? `${dateStr} (Half Day ${rec.halfDaySession?.toUpperCase() || 'FN'})`
        : `${dateStr} (Full Day)`;
      const row = worksheet.addRow([
        idx + 1,
        rec.facultyName,
        rec.employeeId || '-',
        rec.departmentName || rec.departmentId,
        rec.designation || 'Faculty',
        rec.leaveType,
        sessionStr,
        rec.reason || '-',
        rec.substitutionArrangement || 'Not specified',
        rec.approvalStatus.replace(/_/g, ' ').toUpperCase(),
        rec.leaveCardNo || '-',
        rec.principalName || rec.approvedBy || rec.hodName || 'Pending',
      ]);
      row.height = 20;
    });
  }

  worksheet.columns.forEach((column) => {
    let maxLength = 0;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      if (cellLength > maxLength) maxLength = cellLength;
    });
    column.width = Math.min(Math.max(maxLength + 3, 12), 40);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `Leaves_and_ODs_${targetDateOrRange.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`;
  anchor.click();
  window.URL.revokeObjectURL(url);
}
