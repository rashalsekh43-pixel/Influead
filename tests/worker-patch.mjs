// Content-only migration for the existing Influead Pay Worker module.
// Fail closed on an unexpected source layout. Never upload settings or bindings.
export function patchWorker(source) {
  const first = source.indexOf("\n");
  const assets = JSON.parse(
    source.slice("const assets=".length, first).trim().replace(/;$/, ""),
  );
  const anchor = "const b=await api('bill/'+id)";
  const query = "SELECT id,amount,created,paid FROM bills WHERE id=?";
  if (
    !source.startsWith("const assets=") ||
    !assets["/app.js"].includes(anchor) ||
    !source.includes(query)
  )
    throw Error("Review current Worker source before updating.");
  assets["/app.js"] = assets["/app.js"]
    .replace(
      "async function checkout(id){",
      "let watch; async function checkout(id){ clearInterval(watch);",
    )
    .replace(
      anchor,
      anchor +
        `
 const statusURL='https://influead.pages.dev/checkout?order='+encodeURIComponent(id)
 if(b.packageOrder && b.paid){location.replace(statusURL);return}
 `,
    )
    .replace(
      "box.append(document.createElement('hr')",
      `if(b.packageOrder){
 const orderLink=document.createElement('a')
 orderLink.href=statusURL
 orderLink.textContent='Order status & invoice →'
 box.append(orderLink)
 watch=setInterval(async()=>{
 if(document.hidden)return
 try{const updated=await api('bill/'+id);if(updated.paid)location.replace(statusURL)}catch{msg.textContent='Check your connection and refresh the payment status.'}
 },30000)
 }
 box.append(document.createElement('hr')`,
    );
  if (!assets["/app.js"].includes("orderLink.href=statusURL"))
    throw Error("Unexpected checkout markup");
  return (
    "const assets=" +
    JSON.stringify(assets) +
    ";" +
    source
      .slice(first)
      .replace(
        query,
        "SELECT id,amount,created,paid,EXISTS(SELECT 1 FROM package_orders WHERE package_orders.id=bills.id) AS packageOrder FROM bills WHERE id=?",
      )
  );
}
