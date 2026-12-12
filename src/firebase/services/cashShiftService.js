import {
  getAllDocs,
  getById,
  getSessionClaims,
  nextId,
  normId,
  nowIso,
  putDoc,
} from "../helpers";
import { createDefaultRegisterForBranch } from "./tenantService";

const registerInitLocks = new Map();

export async function listCashRegisters(branchId) {
  const claims = getSessionClaims();
  const brId = normId(branchId ?? claims.branch_id);
  if (!brId) return [];

  if (registerInitLocks.has(brId)) {
    return registerInitLocks.get(brId);
  }

  const work = (async () => {
    let regs = (await getAllDocs("cash_registers")).filter(
      (r) => Number(r.branch_id) === Number(brId) && r.is_active !== false
    );

    if (!regs.length) {
      const branch = await getById("branches", brId);
      const bizId = branch?.business_id ?? claims.business_id;
      if (bizId) {
        const created = await createDefaultRegisterForBranch(bizId, brId, "Caja Principal");
        regs = [created];
      }
    }

    return regs.sort((a, b) => a.id - b.id);
  })().finally(() => {
    registerInitLocks.delete(brId);
  });

  registerInitLocks.set(brId, work);
  return work;
}

export async function createCashRegister({ branch_id, name }) {
  const claims = getSessionClaims();
  const brId = normId(branch_id ?? claims.branch_id);
  const branch = await getById("branches", brId);
  const bizId = branch?.business_id ?? claims.business_id;
  if (!brId || !name) throw new Error("Sucursal y nombre de caja son obligatorios.");
  return createDefaultRegisterForBranch(bizId, brId, String(name).trim());
}

export async function getActiveShift(branchId) {
  const claims = getSessionClaims();
  const brId = normId(branchId ?? claims.branch_id);
  if (!brId) return { active: false };

  const [shifts, regs] = await Promise.all([
    getAllDocs("cash_shifts"),
    listCashRegisters(brId),
  ]);

  const openShifts = shifts.filter(
    (s) => Number(s.branch_id) === Number(brId) && s.status === "OPEN"
  );

  if (!openShifts.length) {
    return { active: false, open_shifts: [] };
  }

  const primary = openShifts[0];
  const regMap = Object.fromEntries(regs.map((r) => [Number(r.id), r]));

  return {
    active: true,
    shift: {
      id: primary.id,
      register_id: primary.register_id,
      register_name: regMap[Number(primary.register_id)]?.name || "Caja Principal",
      opened_at: primary.opened_at,
      opening_balance: String(Number(primary.opening_balance || 0).toFixed(2)),
      opened_by_name: primary.opened_by_name || "Cajero",
    },
    open_shifts: openShifts.map((s) => ({
      ...s,
      register_name: regMap[Number(s.register_id)]?.name || "Caja",
    })),
  };
}

export async function openCashShift({ branch_id, register_id, opening_balance }) {
  const claims = getSessionClaims();
  const brId = normId(branch_id ?? claims.branch_id);
  const regId = normId(register_id);
  if (!brId || !regId) throw new Error("Selecciona sucursal y caja.");

  const branch = await getById("branches", brId);
  const bizId = branch?.business_id ?? claims.business_id;

  const shifts = await getAllDocs("cash_shifts");
  const alreadyOpenOnReg = shifts.find(
    (s) =>
      Number(s.branch_id) === Number(brId) &&
      Number(s.register_id) === Number(regId) &&
      s.status === "OPEN"
  );

  if (alreadyOpenOnReg) {
    throw new Error("Esta caja ya tiene un turno abierto. Ciérrala antes de abrir otro.");
  }

  const id = await nextId("cash_shifts");
  const shift = await putDoc("cash_shifts", id, {
    id,
    register_id: regId,
    branch_id: brId,
    business_id: bizId,
    opened_by_id: claims.user_id ?? null,
    opened_by_name: claims.full_name || claims.username || "Mostrador",
    closed_by_id: null,
    closed_by_name: null,
    opened_at: nowIso(),
    closed_at: null,
    opening_balance: Number(opening_balance || 0),
    expected_closing_balance: null,
    actual_closing_balance: null,
    difference: null,
    status: "OPEN",
    notes: null,
  });

  return { message: "Turno abierto", shift };
}

export async function getCashCutPreview({ branch_id = null, shift_id = null } = {}) {
  const claims = getSessionClaims();
  const brId = normId(branch_id ?? claims.branch_id);
  if (!brId) throw new Error("Selecciona una sucursal.");

  const [shifts, regs, cuts, orders, payments, expenses] = await Promise.all([
    getAllDocs("cash_shifts"),
    listCashRegisters(brId),
    getAllDocs("cash_cuts"),
    getAllDocs("orders"),
    getAllDocs("order_payments"),
    getAllDocs("expenses"),
  ]);

  const regMap = Object.fromEntries(regs.map((r) => [Number(r.id), r]));
  const openShifts = shifts.filter(
    (s) => Number(s.branch_id) === Number(brId) && s.status === "OPEN"
  );

  const activeShift = shift_id
    ? openShifts.find((s) => Number(s.id) === Number(shift_id)) || openShifts[0]
    : openShifts[0] || null;

  const branchCuts = cuts
    .filter((c) => Number(c.branch_id) === Number(brId))
    .sort((a, b) => String(b.cut_at || "").localeCompare(String(a.cut_at || "")));
  const lastCut = branchCuts[0] || null;

  const now = nowIso();
  const periodFrom = activeShift?.opened_at || lastCut?.cut_at || now;
  const openingBalance = activeShift ? Number(activeShift.opening_balance || 0) : 0;

  // Payments belonging to this shift (or created since periodFrom on this branch)
  const shiftPayments = payments.filter((p) => {
    if (Number(p.branch_id) !== Number(brId)) return false;
    if (activeShift && p.cash_shift_id) {
      return Number(p.cash_shift_id) === Number(activeShift.id);
    }
    return String(p.created_at || "") >= String(periodFrom);
  });

  let cashSales = 0;
  let cardTotal = 0;
  let pointsTotal = 0;
  for (const p of shiftPayments) {
    const m = String(p.method || "").toLowerCase();
    const amt = Number(p.amount || 0);
    if (m === "cash" || m === "efectivo") cashSales += amt;
    else if (m === "card" || m === "tarjeta") cardTotal += amt;
    else if (m === "points" || m === "puntos") pointsTotal += amt;
  }

  // Expenses paid during this shift on this branch
  const shiftExpenses = expenses.filter((e) => {
    if (Number(e.branch_id) !== Number(brId)) return false;
    if (activeShift && e.cash_shift_id) {
      return Number(e.cash_shift_id) === Number(activeShift.id);
    }
    return String(e.created_at || "") >= String(periodFrom);
  });

  const cashExpenses = shiftExpenses.reduce((s, e) => s + Number(e.total_cost || e.amount || 0), 0);
  const ordersCount = orders.filter(
    (o) => Number(o.branch_id) === Number(brId) && String(o.order_date || "") >= String(periodFrom)
  ).length;

  const expectedCash = Math.round((openingBalance + cashSales - cashExpenses) * 100) / 100;

  return {
    has_active_shift: Boolean(activeShift),
    active_shift: activeShift
      ? {
          ...activeShift,
          register_name: regMap[Number(activeShift.register_id)]?.name || "Caja Principal",
        }
      : null,
    open_shifts: openShifts.map((s) => ({
      ...s,
      register_name: regMap[Number(s.register_id)]?.name || "Caja",
    })),
    registers: regs,
    period_from: periodFrom,
    period_to: now,
    orders_count: ordersCount,
    opening_balance: openingBalance,
    cash_sales: Math.round(cashSales * 100) / 100,
    cash_expenses: Math.round(cashExpenses * 100) / 100,
    expected_cash: expectedCash,
    card_total: Math.round(cardTotal * 100) / 100,
    points_total: Math.round(pointsTotal * 100) / 100,
    last_cut_at: lastCut?.cut_at || null,
  };
}

export async function closeShiftAndCreateCashCut({ branch_id, shift_id = null, counted_cash, notes = null }) {
  const claims = getSessionClaims();
  const brId = normId(branch_id ?? claims.branch_id);
  if (!brId) throw new Error("Sucursal requerida.");

  const preview = await getCashCutPreview({ branch_id: brId, shift_id });
  const counted = Number(counted_cash || 0);
  const expected = Number(preview.expected_cash || 0);
  const diff = Math.round((counted - expected) * 100) / 100;
  const closedAt = nowIso();
  const closedByName = claims.full_name || claims.username || "Cajero";
  const branch = await getById("branches", brId);
  const bizId = branch?.business_id ?? claims.business_id;

  // Close the active shift if present
  let closedShiftId = null;
  let registerName = "Caja Principal";
  if (preview.active_shift) {
    closedShiftId = preview.active_shift.id;
    registerName = preview.active_shift.register_name || "Caja Principal";
    await putDoc("cash_shifts", closedShiftId, {
      ...preview.active_shift,
      status: "CLOSED",
      closed_at: closedAt,
      closed_by_id: claims.user_id ?? null,
      closed_by_name: closedByName,
      expected_closing_balance: expected,
      actual_closing_balance: counted,
      difference: diff,
      notes: notes || null,
    });
  }

  const cutId = await nextId("cash_cuts");
  const cutDoc = await putDoc("cash_cuts", cutId, {
    id: cutId,
    business_id: bizId,
    branch_id: brId,
    cash_shift_id: closedShiftId,
    register_name: registerName,
    period_from: preview.period_from,
    period_to: closedAt,
    cut_at: closedAt,
    orders_count: preview.orders_count,
    opening_balance: preview.opening_balance,
    cash_sales: preview.cash_sales,
    cash_expenses: preview.cash_expenses,
    expected_cash: expected,
    counted_cash: counted,
    difference: diff,
    card_total: preview.card_total,
    points_total: preview.points_total,
    notes: notes || null,
    created_by_name: closedByName,
  });

  return cutDoc;
}

export async function listCashCuts({ branch_id = null, limit = 20, offset = 0 } = {}) {
  const claims = getSessionClaims();
  const brId = normId(branch_id ?? claims.branch_id);
  const all = await getAllDocs("cash_cuts");

  const filtered = all
    .filter((c) => {
      if (claims.business_id && Number(c.business_id) !== Number(claims.business_id)) return false;
      if (brId && Number(c.branch_id) !== Number(brId)) return false;
      return true;
    })
    .sort((a, b) => String(b.cut_at || "").localeCompare(String(a.cut_at || "")));

  const lim = Number(limit || 20);
  const off = Number(offset || 0);
  return {
    items: filtered.slice(off, off + lim),
    total: filtered.length,
  };
}
