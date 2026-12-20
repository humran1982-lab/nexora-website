import { calcArrears, loadChanges, salaryAsOf } from "@/lib/salaryAsOf";
import {
  calcLeavingProration,
  calcProration,
  daysForCycle,
  loadExit,
  loadProrationContext,
  prorationForMonth,
} from "@/lib/proration";
import { calcLeaveDeduction } from "@/lib/leavePay";
import { holdToRows, loadHolds } from "@/lib/leaveHold";
import { advanceToRows, loadPaidAdvances } from "@/lib/leaveAdvance";
import { ssForEmployee, type SsPayrollContext } from "@/lib/socialSecurityPayroll";
import { currencyDecimals } from "@/lib/currency";

// The decimals of the currency of the company (3 for the dinars, 2 for the pound and the riyal, 0 for the yen): every amount of the payslip is rounded to them.
// Read once for each client of a request (a payroll run asks for many employees).
const DEC = new WeakMap<object, Promise<number>>();
function decimalsOf(supabase: any): Promise<number> {
  let p = DEC.get(supabase);
  if (!p) {
    p = Promise.resolve(supabase.from("company_settings").select("currency").limit(1)).then(
      (r: any) => currencyDecimals(r?.data?.[0]?.currency),
      () => 3
    );
    DEC.set(supabase, p);
  }
  return p;
}

export async function calcEmployeePayroll(
  supabase: any,
  emp: any,
  start: string,
  end: string,
  // socialSecurity: only the callers that make the payslips of a cycle give it (undefined = no social security; null = it is off)
  opts: { asPayroll?: boolean; exit?: any; socialSecurity?: SsPayrollContext | null } = {}) {
  const code = emp.employee_code;
  const d = await decimalsOf(supabase);
  const rnd = (v: number) => {
    const f = 10 ** d;
    return Math.round(v * f) / f;
  };
  const cycleMonth = `${String(end).slice(0, 7)}-01`; // the month the cycle ends in (a cycle with a cut-off day starts in the month before)

  // batch 1: everything that does not depend on another answer runs together
  const [salRes, changes, prCtx, exit, earningsRes, overtimeRes, deductionRes, loanRes] =
    await Promise.all([
      supabase
        .from("employee_salary")
        .select("basic_salary, amount, allowance_type")
        .eq("employee_code", code),
      loadChanges(supabase, emp.id),
      loadProrationContext(supabase, emp.id),
      opts.exit !== undefined ? Promise.resolve(opts.exit) : loadExit(supabase, emp.id),      supabase
        .from("employee_earnings")
        .select("amount")
        .eq("employee_id", emp.id)
        .eq("posted", true)
        .gte("date", start)
        .lte("date", end),
      supabase
        .from("overtime_entries")
        .select("amount")
        .eq("employee_id", emp.id)
        .eq("status", "posted")
        .gte("ot_date", start)
        .lte("ot_date", end),
      supabase
        .from("employee_deductions")
        .select("amount")
        .eq("employee_id", emp.id)
        .eq("posted", true)
        .gte("date", start)
        .lte("date", end),
      // LOANS: installments due up to this cycle's month, of approved loans
      supabase
        .from("loan_installments")
        .select("amount, employee_loans!inner(employee_id, status)")
        .eq("status", "scheduled")
        .lte("due_month", cycleMonth)
        .eq("employee_loans.employee_id", emp.id)
        .eq("employee_loans.status", "active"),
    ]);

  // CURRENT SALARY (basic + allowances)
  const rows = salRes.data || [];
  const basicRow = rows.find((r: any) => r.allowance_type == null);
  const currentBasic = Number(basicRow?.basic_salary) || Number(basicRow?.amount) || 0;
  const currentAllowances = rows
    .filter((r: any) => r.allowance_type != null)
    .map((r: any) => ({ type: String(r.allowance_type), amount: Number(r.amount || 0) }));

  // the salary of THIS cycle's month: changes that start later are taken back
  const asOf = salaryAsOf(currentBasic, currentAllowances, changes, cycleMonth);

  // PRORATION: a joiner is paid for the working days from his joining date,
  // a leaver for the working days up to his last working day
  const joinPr = calcProration(prCtx, start, end);
  // the last salary of a leaver that is paid in the settlement is valued as if it were paid in payroll
  const exitForCalc = opts.asPayroll && exit ? { ...exit, mode: "payroll" as const } : exit;
  const leavePr = calcLeavingProration(prCtx, start, end, exitForCalc);  // the smaller factor wins (a joiner who also leaves in the same month)
  const pr =
    leavePr.excluded || leavePr.prorated
      ? { ...leavePr, factor: Math.min(joinPr.factor, leavePr.factor) }
      : joinPr;
  const basicSalary = rnd(asOf.basic * pr.factor);
  const totalAllowances = rnd(asOf.allowances * pr.factor);

  // batch 2: the leaves and the arrears do not depend on each other
  const [leave, arrears, holds, advances] = await Promise.all([
    // LEAVES: unpaid leave and sick leave by tiers take part of the salary
    calcLeaveDeduction(supabase, {
      employeeId: emp.id,
      start,
      end,
      basic: currentBasic,
      allowances: currentAllowances,
      changes,
      cycleMonth,
      daysType: prCtx.type,
      daysValue: prCtx.value,
      fixedSalary: rnd(basicSalary + totalAllowances),
    }),
    // ARREARS of salary changes for closed months
    calcArrears(
      supabase,
      emp.id,
      cycleMonth,
      changes,
      { basic: currentBasic, allowances: currentAllowances },
           (month) => prorationForMonth(prCtx, month).factor
    ),
    // LEAVES NOT RESUMED: the salary is held until he is resumed
    loadHolds(supabase, { start, end, employeeId: emp.id }),
    // LEAVE SALARY PAID IN ADVANCE (recorded as paid): taken back from the salary of its month
    loadPaidAdvances(supabase, { month: String(end).slice(0, 7), employeeId: emp.id }).catch(
      () => new Map<string, any[]>()
    ),
  ]);

  const cycleLen = Math.round((Date.parse(String(end).slice(0, 10)) - Date.parse(String(start).slice(0, 10))) / 86400000) + 1;
  const heldRows = holdToRows(holds.get(emp.id) || [], {
    fixedSalary: rnd(basicSalary + totalAllowances),
    monthlySalary: asOf.basic + asOf.allowances,
    divisor: prCtx.type === "fixed" && Number(prCtx.value) > 0 ? Number(prCtx.value) : cycleLen,
  });
  const leaveRows = [...leave.rows, ...heldRows];
  // a currency of 2 (or 0) decimals: every line is rounded to it and the total is the sum of the lines, so the lines and the total of the payslip always agree
  const roundRows = (rs: any[]) => {
    if (d !== 3) rs.forEach((r) => { r.deducted = rnd(r.deducted); r.gross = rnd(r.gross); r.paid = rnd(r.paid); });
  };
  roundRows(leaveRows);
  let leaveDeduction = d !== 3
    ? rnd(leaveRows.reduce((s, r) => s + r.deducted, 0))
    : rnd(leave.total + heldRows.reduce((s, r) => s + r.deducted, 0));
  // the deductions of the leaves and of the holds together never exceed the fixed salary of the cycle
  const leaveCap = Math.max(0, rnd(basicSalary + totalAllowances));
  if (leaveDeduction > leaveCap && leaveDeduction > 0) {
    const k = leaveCap / leaveDeduction;
    leaveRows.forEach((r) => {
      r.deducted = rnd(r.deducted * k);
      r.paid = Math.max(0, rnd(r.gross - r.deducted));
    });
    leaveDeduction = leaveCap;
  }
  const leaveDays = leave.days + heldRows.reduce((s, r) => s + r.days, 0);
  const totalArrears = d !== 3 ? rnd(arrears.total) : arrears.total;

  // rounded to 3 decimals: adding many amounts as they are gives 1284.4789999999998
  const totalEarnings = rnd(
    earningsRes.data?.reduce((s: number, e: any) => s + Number(e.amount || 0), 0) || 0
  );
  const totalOvertime = rnd(
    overtimeRes.data?.reduce((s: number, o: any) => s + Number(o.amount || 0), 0) || 0
  );
  const otherDeductions = rnd(
    deductionRes.data?.reduce((s: number, d: any) => s + Number(d.amount || 0), 0) || 0
  );

  const gross = rnd(
    basicSalary + totalAllowances + totalEarnings + totalOvertime + totalArrears
  );
  // the net never goes below zero because of a leave deduction or a held salary
  if (otherDeductions + leaveDeduction > gross && leaveDeduction > 0) {
    const target = Math.max(0, rnd(gross - otherDeductions));
    const k = target / leaveDeduction;
    leaveRows.forEach((r) => {
      r.deducted = rnd(r.deducted * k);
      r.paid = Math.max(0, rnd(r.gross - r.deducted));
    });
    leaveDeduction = target;
  }
  // LEAVE SALARY PAID IN ADVANCE: what was already paid to him is taken back from this month.
  // It takes only what is left after the other deductions (the net never goes below zero).
  const advRoom = Math.max(0, rnd(gross - otherDeductions - leaveDeduction));
  const adv = advanceToRows(advances.get(emp.id) || [], advRoom);
  roundRows(adv.rows);
  const advTotal = d !== 3 ? rnd(adv.rows.reduce((s, r) => s + r.deducted, 0)) : adv.total;
  const allLeaveRows = [...leaveRows, ...adv.rows];
  leaveDeduction = rnd(leaveDeduction + advTotal);

  const loanDue = rnd(
    (loanRes.data || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0)
  );

  // SOCIAL SECURITY of the employee: it comes before the loan, and (like every deduction) never takes the net below zero.
  // The share of the company is not deducted: it is kept with the payslip.
  const ss = opts.socialSecurity !== undefined
    ? ssForEmployee(opts.socialSecurity, {
        emp,
        cycleMonth,
        currentBasic,
        currentAllowances,
        changes,
        paidDays: daysForCycle(prCtx, start, end, pr),
        proratedDays: pr.prorated ? pr.worked : null,
        proratedDivisor: pr.prorated ? pr.divisor : null,
        leaving: !!(leavePr.prorated || leavePr.excluded),
      })
    : null;
  const ssRoom = Math.max(0, rnd(gross - otherDeductions - leaveDeduction));
  const socialSecurity = ss ? (d !== 3 ? rnd(Math.min(ss.employee, ssRoom)) : Math.min(ss.employee, ssRoom)) : 0;

  // the net salary never goes below zero: the loan takes only what is left
  const room = Math.max(0, rnd(gross - otherDeductions - leaveDeduction - socialSecurity));
  const totalLoans = Math.min(loanDue, room);

  const totalDeductions = rnd(otherDeductions + leaveDeduction + socialSecurity + totalLoans);
  const net = rnd(gross - totalDeductions);

  return {
    basic_salary: basicSalary,
    total_allowances: totalAllowances,
    total_earnings: totalEarnings,
    total_overtime: totalOvertime,
    total_arrears: totalArrears,
    total_deductions: totalDeductions,
    total_loans: totalLoans,
    leave_deduction: leaveDeduction,
    leave_days: leaveDays,
    leave_details: allLeaveRows,
    total_gross_salary: gross,
    net_salary: net,
    prorated_days: pr.prorated ? pr.worked : null,
    prorated_divisor: pr.prorated ? pr.divisor : null,
    paid_days: daysForCycle(prCtx, start, end, pr),
    // only when the caller asked for the social security (the payslips of a cycle): what was deducted, the share of the company, the base, and how it was found
    ...(ss
      ? { social_security: socialSecurity, ss_employer: ss.employer, ss_base: ss.base, ss_details: ss.details ? { ...ss.details, due: ss.employee, deducted: socialSecurity } : null }
      : opts.socialSecurity === null
      ? { social_security: 0, ss_employer: 0, ss_base: 0, ss_details: null }
      : {}),
  };
}