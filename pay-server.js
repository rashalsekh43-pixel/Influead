import { hash } from "./server.js";
import { money, plans, ist } from "./payments.js";
export const orderQuery = `SELECT o.id,o.plan,o.amount,o.created,o.customer,b.paid,b.ref,c.credited,e.state,e.reason,e.claim,e.image IS NOT NULL AS attached
FROM package_orders o JOIN bills b ON b.id=o.id AND o.amount=b.amount
LEFT JOIN package_credits c ON c.order_id=o.id AND c.ref=b.ref
LEFT JOIN payment_events e ON e.seq=(SELECT max(seq) FROM payment_events WHERE order_id=o.id)`;
export function receipt(order) {
  if (
    !Number.isSafeInteger(order.paid) ||
    order.paid < order.created ||
    !/^\d{12}$/.test(order.ref) ||
    order.amount !== plans[order.plan]
  )
    return null;
  return {
    invoice: "INF-" + order.id.toUpperCase(),
    customer: JSON.parse(order.customer),
    reference: order.ref,
    paid: order.credited || order.paid,
    confirmed: order.paid,
  };
}
export async function create(db, owner, request, plan, data) {
  const now = Date.now(),
    id = crypto.randomUUID(),
    amount = plans[plan];
  const email = await hash(data.email),
    phone = await hash(data.phone);
  // One transaction. Concurrent retries cannot create a second bill.
  const [insert, bill] = await db.batch([
    db
      .prepare(
        `INSERT INTO package_orders(id,plan,amount,created,owner,request,email_key,phone_key,customer)
 SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (
 SELECT 1 FROM package_orders o JOIN bills b ON o.id=b.id WHERE o.plan=? AND (o.email_key=? OR o.phone_key=?) AND ((b.paid IS NULL AND NOT EXISTS(SELECT 1 FROM payment_events WHERE order_id=o.id AND state='Expired')) OR b.paid>?)
 ) ON CONFLICT(request) DO NOTHING`,
      )
      .bind(
        id,
        plan,
        amount,
        now,
        owner,
        request,
        email,
        phone,
        JSON.stringify(data),
        plan,
        email,
        phone,
        now - 86400000,
      ),
    db
      .prepare(
        `INSERT INTO bills(id,amount,created,campaign) SELECT id,amount,created,? FROM package_orders WHERE id=?`,
      )
      .bind("Influead " + plan + " · " + id, id),
  ]);
  if (!insert.success || !bill.success) throw Error();
  if (bill.meta.changes === 1) return { id, fresh: true };
  const existing = await db
    .prepare(
      `SELECT o.id FROM package_orders o JOIN bills b ON o.id=b.id WHERE owner=? AND plan=? AND email_key=? AND phone_key=? AND (request=? OR (b.paid IS NULL AND NOT EXISTS(SELECT 1 FROM payment_events WHERE order_id=o.id AND state='Expired')) OR b.paid>?) ORDER BY o.created DESC LIMIT 1`,
    )
    .bind(owner, plan, email, phone, request, now - 86400000)
    .first();
  return existing && { id: existing.id, fresh: false };
}
export async function paymentRows(db, offset, params) {
  const term = (params.get("q") || "").trim().slice(0, 120);
  const day = params.get("day");
  const start = day ? Date.parse(day + "T00:00:00+05:30") : 0;

  const { results } = await db
    .prepare(
      orderQuery +
        ` WHERE instr(lower(o.customer||o.id||o.plan||coalesce(b.ref,e.claim,'')),lower(?))>0 AND o.created>=? AND o.created<? ORDER BY o.created DESC,o.id LIMIT 21 OFFSET ?`,
    )
    .bind(term, start, day ? start + 86400000 : Number.MAX_SAFE_INTEGER, offset)
    .all();
  return Promise.all(
    results.map(async (o) => {
      const history = await db
        .prepare(
          "SELECT at,actor,state,reason,claim,seq,image IS NOT NULL AS attached FROM payment_events WHERE order_id=? ORDER BY seq",
        )
        .bind(o.id)
        .all();
      const proof = receipt(o);
      return {
        id: o.id,
        kind: "payments",
        created_at: new Date(o.created)
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
        status: status(o),
        data: JSON.stringify({
          ...JSON.parse(o.customer),
          package: o.plan,
          audit: history.results
            .map((h) =>
              [ist(h.at), h.actor, h.state, h.reason, h.claim]
                .filter(Boolean)
                .join(" · "),
            )
            .join(" / "),
          screenshots: history.results
            .filter((h) => h.attached)
            .map((h) => h.seq),
          submittedUTR: o.claim,
          amount: money(o.amount),
          ...(proof
            ? {
                reference: proof.reference,
                paymentDate: ist(proof.paid),
                invoice: proof.invoice,
              }
            : {}),
        }),
      };
    }),
  );
}
export async function confirmCredit(db, { id, value }, actor) {
  const { ref, amount, verified, credited } = value || {};
  const now = Date.now();
  if (
    verified !== true ||
    typeof ref !== "string" ||
    !/^\d{12}$/.test(ref) ||
    !Number.isSafeInteger(amount) ||
    !Number.isSafeInteger(credited) ||
    credited > now ||
    typeof id !== "string"
  )
    return false;
  // Both statements commit together. The Worker's global UNIQUE ref also covers legacy bills.
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE OR IGNORE bills SET paid=?,ref=? WHERE id=? AND amount=? AND paid IS NULL AND ref IS NULL AND created<=?
 AND EXISTS(SELECT 1 FROM package_orders WHERE id=bills.id AND amount=bills.amount)
 AND NOT EXISTS(SELECT 1 FROM payment_events WHERE claim=? AND order_id<>bills.id)
 AND coalesce((SELECT state FROM payment_events WHERE order_id=bills.id ORDER BY seq DESC LIMIT 1),'Pending Payment') IN ('Pending Payment','Pending Verification')
 AND coalesce((SELECT claim FROM payment_events WHERE order_id=bills.id ORDER BY seq DESC LIMIT 1),?)=?`,
      )
      .bind(now, ref, id, amount, credited + 59999, ref, ref, ref),
    db
      .prepare(
        `INSERT INTO package_credits(order_id,credited,checked,ref) SELECT id,?,?,ref FROM bills WHERE id=? AND paid=? AND ref=? AND changes()=1`,
      )
      .bind(credited, now, id, now, ref),
    db
      .prepare(
        "INSERT INTO payment_events(order_id,at,actor,state,reason) SELECT ?,?,?,'Verified',? WHERE changes()=1",
      )
      .bind(id, now, actor, ref),
  ]);
  return changed.success && changed.meta.changes === 1;
}

export function status(row) {
  return row.state === "Refunded"
    ? "Refunded"
    : receipt(row)
      ? "Verified"
      : row.state || "Pending Payment";
}

// Accept the bounded baseline JPEG emitted by the checkout canvas.
// Check frame dimensions before allowing an admin browser to decode it.
function screenshotJPEG(bytes) {
  const view = new DataView(bytes.buffer);
  if (
    bytes.length < 32 ||
    view.getUint16(0) !== 0xffd8 ||
    view.getUint16(bytes.length - 2) !== 0xffd9
  )
    return false;
  let frame = false;
  for (let i = 2; i + 4 < bytes.length;) {
    if (bytes[i] !== 255) return false;
    const marker = bytes[i + 1],
      length = view.getUint16(i + 2);
    if (length < 2 || i + 2 + length > bytes.length) return false;
    if (marker === 0xda) return frame && length >= 6;
    if (marker === 0xc0) {
      if (frame || length < 11 || bytes[i + 4] !== 8) return false;
      const height = view.getUint16(i + 5),
        width = view.getUint16(i + 7);
      if (!height || !width || Math.max(height, width) > 1400) return false;
      frame = true;
    } else if (![0xe0, 0xe1, 0xe2, 0xdb, 0xc4, 0xdd].includes(marker))
      return false;
    i += 2 + length;
  }
  return false;
}

export async function submit(db, owner, { id, ref, image }) {
  if (
    typeof id !== "string" ||
    typeof ref !== "string" ||
    !/^\d{12}$/.test(ref)
  )
    return false;
  let bytes = null;
  if (image !== undefined) {
    if (typeof image !== "string" || image.length > 500000) return false;
    try {
      bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
    } catch {
      return false;
    }
    if (!screenshotJPEG(bytes)) return false;
  }
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO payment_events(order_id,at,actor,state,claim,image)
 SELECT o.id,?,'customer','Pending Verification',?,? FROM package_orders o JOIN bills b ON o.id=b.id
 WHERE o.id=? AND o.owner=? AND b.paid IS NULL AND b.amount=o.amount
 AND NOT EXISTS(SELECT 1 FROM bills WHERE ref=?)
 AND coalesce((SELECT state FROM payment_events WHERE order_id=o.id ORDER BY seq DESC LIMIT 1),'Pending Payment') IN ('Pending Payment','Rejected')`,
    )
    .bind(Date.now(), ref, bytes, id, owner, ref)
    .run();
  return r.meta.changes === 1;
}

export async function review(db, { id, value }, actor) {
  const { state, reason } = value || {};
  const prior = new Map([
    ["Rejected", "Pending Verification"],
    ["Expired", "Pending Payment"],
    ["Refunded", "Verified"],
  ]).get(state);
  if (
    !prior ||
    typeof id !== "string" ||
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.length > 300
  )
    return false;
  const r = await db
    .prepare(
      `INSERT INTO payment_events(order_id,at,actor,state,reason)
 SELECT o.id,?,?,?,? FROM package_orders o JOIN bills b ON o.id=b.id WHERE o.id=?
 AND coalesce((SELECT state FROM payment_events WHERE order_id=o.id ORDER BY seq DESC LIMIT 1),CASE WHEN b.paid IS NULL THEN 'Pending Payment' ELSE 'Verified' END)=?
 AND (b.paid IS NOT NULL)=?`,
    )
    .bind(
      Date.now(),
      actor,
      state,
      reason.trim(),
      id,
      prior,
      Number(state === "Refunded"),
    )
    .run();
  return r.meta.changes === 1;
}
