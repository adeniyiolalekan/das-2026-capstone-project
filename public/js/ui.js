export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  const childList = Array.isArray(children) ? children : [children];

  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === "textContent") {
      node.textContent = String(value);
    } else if (key === "className") {
      node.className = String(value);
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "attributes") {
      for (const [attr, attrVal] of Object.entries(value)) {
        if (attrVal != null) node.setAttribute(attr, String(attrVal));
      }
    } else {
      node[key] = value;
    }
  }

  for (const child of childList) {
    if (child == null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  return node;
}

export function formatPrice(cents) {
  const naira = Math.round(Number(cents)) / 100;
  return `₦${naira.toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  })}`;
}

export function formatDate(isoString) {
  return new Date(isoString).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}
