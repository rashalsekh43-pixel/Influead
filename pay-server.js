import { hash } from "./server.js";
import { money, plans, ist } from "./payments.js";
export const orderQuery = `SELECT o.id,o.plan,o.amount,o.created,o.customer,b.paid,b.ref,c.credited
FROM package_orders o JOIN bills b ON b.id=o.id AND o.amount=b.amount
LEFT JOIN package_credits c ON c.order_id=o.id AND c.ref=b.ref`;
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
 SELECT 1 FROM package_orders o JOIN bills b ON o.id=b.id WHERE o.plan=? AND (o.email_key=? OR o.phone_key=?) AND (b.paid IS NULL OR b.paid>?)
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
      `SELECT o.id FROM package_orders o JOIN bills b ON o.id=b.id WHERE owner=? AND plan=? AND email_key=? AND phone_key=? AND (request=? OR b.paid IS NULL OR b.paid>?) ORDER BY o.created DESC LIMIT 1`,
    )
    .bind(owner, plan, email, phone, request, now - 86400000)
    .first();
  return existing && { id: existing.id, fresh: false };
}
export async function paymentRows(db, offset) {
  const { results } = await db
    .prepare(orderQuery + " ORDER BY o.created DESC,o.id LIMIT 21 OFFSET ?")
    .bind(offset)
    .all();
  return results.map((o) => {
    const proof = receipt(o);
    return {
      id: o.id,
      kind: "payments",
      created_at: new Date(o.created)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
      status: proof ? "Verified" : "Pending",
      data: JSON.stringify({
        ...JSON.parse(o.customer),
        package: o.plan,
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
  });
}
export async function confirmCredit(db, { id, value }) {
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
 AND EXISTS(SELECT 1 FROM package_orders WHERE id=bills.id AND amount=bills.amount)`,
      )
      .bind(now, ref, id, amount, credited + 59999),
    db
      .prepare(
        `INSERT INTO package_credits(order_id,credited,checked,ref) SELECT id,?,?,ref FROM bills WHERE id=? AND paid=? AND ref=? AND changes()=1`,
      )
      .bind(credited, now, id, now, ref),
  ]);
  return changed.success && changed.meta.changes === 1;
}
