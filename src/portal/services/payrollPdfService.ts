import { jsPDF } from 'jspdf';
import { EmployeeMonthlyPayrollSummary } from '../types/hrAttendanceTypes';
import {
  drawStandardPdfHeader,
  numberToWordsINR,
  TABLE_BORDER_COLOR,
  TABLE_LINE_WIDTH,
} from '../utils/pdfStandardHeader';

function renderSalarySlipPage(doc: jsPDF, summary: EmployeeMonthlyPayrollSummary) {
  const {
    employee,
    month,
    payType,
    dailyBreakdown,
    presentDays,
    halfDays,
    absentDays,
    leaveDays,
    sundayWorkedDays,
    holidayWorkedDays,
    payableDays,
    dailyRate,
    monthlySalaryBase,
    hourlyOtRate,
    totalOtHours,
    baseSalaryEarned,
    otEarnings,
    attendanceBonus,
    totalGrossPayable,
    pfDeduction,
    esicDeduction,
    ptDeduction,
    advanceDeduction,
    penaltyDeduction,
    totalDeductions,
    reimbursementsTotal,
    reimbursementItems,
    netPayable,
  } = summary;

  let currentY = drawStandardPdfHeader(doc, {
    docTitle: 'MONTHLY SALARY SLIP & ATTENDANCE STATEMENT',
    docNumber: `SLIP-${employee.id}-${month.replace('-', '')}`,
    date: new Date().toISOString().split('T')[0],
    plant: `${employee.plant || 'Haridwar'} Unit`,
    badgeText: 'OFFICIAL HR RECORD',
    docSubtitle: 'FORM IV - PAYMENT OF WAGES ACT',
  });

  currentY += 5;

  // 1. Employee & Wage Profile Box
  doc.setFillColor(250, 250, 251);
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.roundedRect(14, currentY, 182, 29, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 25, 28);
  doc.text(`${employee.name} (${employee.id})`, 18, currentY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(119, 123, 134);
  doc.text(`Dept: ${employee.department}  |  Role: ${employee.designation}`, 18, currentY + 10.5);
  doc.text(
    `Pay Mode: ${
      payType === 'FIXED_MONTHLY'
        ? `Fixed Monthly (Rs ${monthlySalaryBase.toLocaleString('en-IN')} / 26 = Rs ${Math.round(dailyRate)}/d)`
        : `Daily + OT (Rs ${dailyRate}/d | OT Rs ${hourlyOtRate}/hr)`
    }`,
    18,
    currentY + 15.5
  );
  doc.text(
    `UAN: ${employee.uanNumber || '-'}  |  ESIC: ${employee.esicNumber || '-'}  |  Plant: ${employee.plant || 'Haridwar'}`,
    18,
    currentY + 20.5
  );
  doc.text(
    `Bank A/C: ${employee.bankAccountNo || '-'}  |  IFSC: ${employee.bankIfsc || '-'}  |  Bank: ${employee.bankName || '-'}`,
    18,
    currentY + 25.5
  );

  // Right-aligned Attendance Summary Column
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(23, 25, 28);
  doc.text(`Salary Month: ${month}`, 192, currentY + 5.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(119, 123, 134);
  doc.text(`Payable Days: ${payableDays} d  (P: ${presentDays}, HD: ${halfDays})`, 192, currentY + 11, { align: 'right' });
  doc.text(`Absent / Leave: ${absentDays} A / ${leaveDays} L (Unpaid)`, 192, currentY + 16, { align: 'right' });
  doc.text(`Sun / Hol Worked: ${sundayWorkedDays} / ${holidayWorkedDays} d`, 192, currentY + 21, { align: 'right' });
  doc.setTextColor(138, 101, 33);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total OT: ${totalOtHours} Hrs`, 192, currentY + 26, { align: 'right' });

  currentY += 33;

  // 2. Side-by-Side Earnings (+ Reimbursements) & Deductions Table (#f2f2f3 headers)
  const leftW = 91;
  const rightX = 105;
  const rightW = 91;

  doc.setFillColor(242, 242, 243);
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(14, currentY, leftW, 6.2, 'FD');
  doc.rect(rightX, currentY, rightW, 6.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('EARNINGS & REIMBURSEMENTS', 17, currentY + 4.3);
  doc.text('AMOUNT (INR)', 102, currentY + 4.3, { align: 'right' });
  doc.text('DEDUCTIONS', rightX + 3, currentY + 4.3);
  doc.text('AMOUNT (INR)', 193, currentY + 4.3, { align: 'right' });

  currentY += 6.2;

  const earningRows: [string, string][] = [
    [`Earned Basic (${payableDays}d @ Rs ${Math.round(dailyRate)})`, `Rs ${baseSalaryEarned.toLocaleString('en-IN')}`],
    [`Overtime Wages (${totalOtHours}h)`, `Rs ${otEarnings.toLocaleString('en-IN')}`],
  ];
  if (attendanceBonus > 0) {
    earningRows.push(['Attendance / Incentive Bonus', `Rs ${attendanceBonus.toLocaleString('en-IN')}`]);
  }
  for (const exp of reimbursementItems.slice(0, 4)) {
    const label = `Exp: ${exp.category}${exp.description ? ` - ${exp.description.slice(0, 18)}` : ''}`;
    earningRows.push([label, `Rs ${exp.amount.toLocaleString('en-IN')}`]);
  }
  if (reimbursementItems.length > 4) {
    const extraSum = reimbursementItems.slice(4).reduce((acc, r) => acc + r.amount, 0);
    earningRows.push([`Other Reimbursements (${reimbursementItems.length - 4} items)`, `Rs ${extraSum.toLocaleString('en-IN')}`]);
  }

  const deductionRows: [string, string][] = [
    ['Employee PF Contribution', `Rs ${pfDeduction.toLocaleString('en-IN')}`],
    ['Employee ESIC (0.75%)', `Rs ${esicDeduction.toLocaleString('en-IN')}`],
    ['Professional Tax (PT)', `Rs ${ptDeduction.toLocaleString('en-IN')}`],
    ['Advance / EMI Recovery', `Rs ${advanceDeduction.toLocaleString('en-IN')}`],
  ];
  if (penaltyDeduction > 0) {
    deductionRows.push(['Other Penalties / Fines', `Rs ${penaltyDeduction.toLocaleString('en-IN')}`]);
  }

  const maxLines = Math.max(earningRows.length, deductionRows.length);
  const lineH = 5.0;

  for (let i = 0; i < maxLines; i++) {
    if (i % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, currentY, 182, lineH, 'F');
    }
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(14, currentY, leftW, lineH, 'D');
    doc.rect(rightX, currentY, rightW, lineH, 'D');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(23, 25, 28);

    if (earningRows[i]) {
      doc.text(earningRows[i][0], 17, currentY + 3.5);
      doc.text(earningRows[i][1], 102, currentY + 3.5, { align: 'right' });
    }
    if (deductionRows[i]) {
      doc.text(deductionRows[i][0], rightX + 3, currentY + 3.5);
      doc.text(deductionRows[i][1], 193, currentY + 3.5, { align: 'right' });
    }
    currentY += lineH;
  }

  // Totals row
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, leftW, 5.8, 'FD');
  doc.rect(rightX, currentY, rightW, 5.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('GROSS + REIMBURSEMENTS', 17, currentY + 4.0);
  doc.text(`Rs ${(totalGrossPayable + reimbursementsTotal).toLocaleString('en-IN')}`, 102, currentY + 4.0, { align: 'right' });
  doc.text('TOTAL DEDUCTIONS', rightX + 3, currentY + 4.0);
  doc.text(`Rs ${totalDeductions.toLocaleString('en-IN')}`, 193, currentY + 4.0, { align: 'right' });

  currentY += 8;

  // 3. Net In-Hand Payable Highlight Bar (Champagne Tint)
  doc.setFillColor(250, 243, 224);
  doc.setDrawColor(192, 151, 72);
  doc.setLineWidth(0.5);
  doc.roundedRect(14, currentY, 182, 11, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.0);
  doc.setTextColor(138, 101, 33);
  doc.text(`NET PAYABLE IN-HAND: Rs ${netPayable.toLocaleString('en-IN')}`, 18, currentY + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(23, 25, 28);
  doc.text(`In Words: ${numberToWordsINR(netPayable)}`, 18, currentY + 9.2);

  currentY += 15;

  // 4. Daily Attendance & OT Log Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(23, 25, 28);
  doc.text('DAY-BY-DAY ATTENDANCE, IN/OUT & OT LOG', 14, currentY - 1.5);

  const colPositions = [14, 36, 51, 78, 102, 126, 148, 170];
  const headers = ['Date', 'Day', 'Tag / Status', 'In Punch', 'Out Punch', 'Work Hrs', 'OT Hrs', 'Day Earned'];

  const headerHeight = 5.6;
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, headerHeight, 'F');
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(14, currentY, 182, headerHeight, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(23, 25, 28);
  headers.forEach((h, i) => {
    doc.text(h, colPositions[i] + 1.5, currentY + 3.9);
  });
  currentY += headerHeight;

  const rowHeight = 4.0;
  dailyBreakdown.forEach((row, idx) => {
    if (currentY + rowHeight > 276) {
      doc.addPage();
      currentY = 18;
      doc.setFillColor(242, 242, 243);
      doc.rect(14, currentY, 182, headerHeight, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      headers.forEach((h, i) => {
        doc.text(h, colPositions[i] + 1.5, currentY + 3.9);
      });
      currentY += headerHeight;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, currentY, 182, rowHeight, 'F');
    }
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.setLineWidth(TABLE_LINE_WIDTH);
    doc.rect(14, currentY, 182, rowHeight, 'D');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(23, 25, 28);
    doc.text(row.date, colPositions[0] + 1.5, currentY + 2.9);
    doc.text(row.dayName, colPositions[1] + 1.5, currentY + 2.9);

    const tagText =
      row.dayTag === 'SUNDAY_WORKED'
        ? 'SUN WORKED'
        : row.dayTag === 'HOLIDAY_WORKED'
          ? 'HOL WORKED'
          : row.dayTag === 'WEEKLY_OFF'
            ? 'WEEK OFF'
            : row.dayTag === 'HOLIDAY'
              ? 'HOLIDAY'
              : row.dayTag === 'UNPAID_LEAVE'
                ? 'LEAVE (LWP)'
                : row.status;

    if (row.status === 'PRESENT' || row.status === 'LATE') {
      doc.setTextColor(16, 120, 70);
    } else if (row.status === 'ABSENT') {
      doc.setTextColor(180, 40, 40);
    } else {
      doc.setTextColor(120, 100, 30);
    }
    doc.text(tagText, colPositions[2] + 1.5, currentY + 2.9);

    doc.setTextColor(23, 25, 28);
    doc.text(row.inTime || '--', colPositions[3] + 1.5, currentY + 2.9);
    doc.text(row.outTime || '--', colPositions[4] + 1.5, currentY + 2.9);
    doc.text(row.workHours > 0 ? `${row.workHours}h` : '--', colPositions[5] + 1.5, currentY + 2.9);

    if (row.otHours > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(138, 101, 33);
      doc.text(`+${row.otHours}h`, colPositions[6] + 1.5, currentY + 2.9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(23, 25, 28);
    } else {
      doc.text('--', colPositions[6] + 1.5, currentY + 2.9);
    }

    doc.setFont('helvetica', 'bold');
    doc.text(`Rs ${row.earnedAmount}`, colPositions[7] + 1.5, currentY + 2.9);

    currentY += rowHeight;
  });

  // Footer Summary & Signatures
  if (currentY + 18 > 286) {
    doc.addPage();
    currentY = 20;
  }
  doc.setFillColor(242, 242, 243);
  doc.rect(14, currentY, 182, 6.0, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text('ATTENDANCE WAGE SUBTOTAL', 16, currentY + 4.1);
  doc.text(`${totalOtHours} OT Hrs`, colPositions[6] + 1.5, currentY + 4.1);
  doc.text(`Rs ${totalGrossPayable.toLocaleString('en-IN')}`, colPositions[7] + 1.5, currentY + 4.1);

  currentY += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(119, 123, 134);
  doc.text('Employee Signature: _______________________', 14, currentY);
  doc.text('Authorised Signatory (HR / Accounts): _______________________', 196, currentY, { align: 'right' });
}

export function generateEmployeeSalarySlipPDF(summary: EmployeeMonthlyPayrollSummary) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderSalarySlipPage(doc, summary);
  doc.save(`PaintKing_Salary_Slip_${summary.employee.id}_${summary.month}.pdf`);
}

export function generateBulkSalarySlipsPDF(summaries: EmployeeMonthlyPayrollSummary[], month: string) {
  if (summaries.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  summaries.forEach((summary, index) => {
    if (index > 0) doc.addPage();
    renderSalarySlipPage(doc, summary);
  });
  doc.save(`PaintKing_All_Salary_Slips_${month}.pdf`);
}

export function generateCombinedPayrollRegisterPDF(summaries: EmployeeMonthlyPayrollSummary[], month: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  let y = drawStandardPdfHeader(doc, {
    docTitle: 'CONSOLIDATED MONTH-END PAYROLL REGISTER',
    docNumber: `REG-${month.replace('-', '')}`,
    date: new Date().toISOString().split('T')[0],
    plant: 'All Plants / HR & Accounts',
    badgeText: 'CA / PAYOUT SHEET',
    docSubtitle: `SALARY REGISTER FOR ${month}`,
  });

  y += 6;
  const cols = [14, 34, 72, 92, 108, 124, 150, 178, 206, 232, 258];
  const hdrs = ['Emp ID', 'Name', 'Pay Type', 'Days', 'OT', 'Base+OT', 'PF+ESIC', 'Adv Cut', 'Expenses', 'Net Pay', 'Bank A/C'];

  doc.setFillColor(242, 242, 243);
  doc.setDrawColor(...TABLE_BORDER_COLOR);
  doc.setLineWidth(TABLE_LINE_WIDTH);
  doc.rect(14, y, 269, 6.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  hdrs.forEach((h, i) => doc.text(h, cols[i] + 1.5, y + 4.4));
  y += 6.5;

  const rowH = 5.4;
  summaries.forEach((s, idx) => {
    if (y + rowH > 192) {
      doc.addPage();
      y = 18;
      doc.setFillColor(242, 242, 243);
      doc.rect(14, y, 269, 6.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.0);
      hdrs.forEach((h, i) => doc.text(h, cols[i] + 1.5, y + 4.4));
      y += 6.5;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, y, 269, rowH, 'F');
    }
    doc.setDrawColor(...TABLE_BORDER_COLOR);
    doc.rect(14, y, 269, rowH, 'D');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(23, 25, 28);
    doc.text(s.employee.id, cols[0] + 1.5, y + 3.7);
    doc.text(s.employee.name.slice(0, 22), cols[1] + 1.5, y + 3.7);
    doc.text(s.payType === 'FIXED_MONTHLY' ? 'Fixed/26' : 'Daily+OT', cols[2] + 1.5, y + 3.7);
    doc.text(`${s.payableDays}d`, cols[3] + 1.5, y + 3.7);
    doc.text(`${s.totalOtHours}h`, cols[4] + 1.5, y + 3.7);
    doc.text(`Rs ${s.totalGrossPayable.toLocaleString('en-IN')}`, cols[5] + 1.5, y + 3.7);
    doc.text(`Rs ${(s.pfDeduction + s.esicDeduction + s.ptDeduction).toLocaleString('en-IN')}`, cols[6] + 1.5, y + 3.7);
    doc.text(`Rs ${s.advanceDeduction.toLocaleString('en-IN')}`, cols[7] + 1.5, y + 3.7);
    doc.text(`Rs ${s.reimbursementsTotal.toLocaleString('en-IN')}`, cols[8] + 1.5, y + 3.7);
    doc.setFont('helvetica', 'bold');
    doc.text(`Rs ${s.netPayable.toLocaleString('en-IN')}`, cols[9] + 1.5, y + 3.7);
    doc.setFont('helvetica', 'normal');
    doc.text((s.employee.bankAccountNo || '-').slice(-8), cols[10] + 1.5, y + 3.7);

    y += rowH;
  });

  const totGross = summaries.reduce((a, b) => a + b.totalGrossPayable, 0);
  const totStat = summaries.reduce((a, b) => a + b.pfDeduction + b.esicDeduction + b.ptDeduction, 0);
  const totAdv = summaries.reduce((a, b) => a + b.advanceDeduction, 0);
  const totExp = summaries.reduce((a, b) => a + b.reimbursementsTotal, 0);
  const totNet = summaries.reduce((a, b) => a + b.netPayable, 0);

  doc.setFillColor(242, 242, 243);
  doc.rect(14, y, 269, 6.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(23, 25, 28);
  doc.text(`TOTAL (${summaries.length} STAFF)`, cols[0] + 1.5, y + 4.3);
  doc.text(`Rs ${totGross.toLocaleString('en-IN')}`, cols[5] + 1.5, y + 4.3);
  doc.text(`Rs ${totStat.toLocaleString('en-IN')}`, cols[6] + 1.5, y + 4.3);
  doc.text(`Rs ${totAdv.toLocaleString('en-IN')}`, cols[7] + 1.5, y + 4.3);
  doc.text(`Rs ${totExp.toLocaleString('en-IN')}`, cols[8] + 1.5, y + 4.3);
  doc.text(`Rs ${totNet.toLocaleString('en-IN')}`, cols[9] + 1.5, y + 4.3);

  doc.save(`PaintKing_Payroll_Register_${month}.pdf`);
}
