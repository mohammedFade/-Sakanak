export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

export function money(value) {
  return `${Number(value || 0).toLocaleString("ar-SD")} جنيه`;
}

export function formatDate(value) {
  if (!value) return "غير محدد";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "غير محدد";
  return new Intl.DateTimeFormat("ar-SD", { dateStyle: "medium" }).format(date);
}

export function toast(message) {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    document.body.append(region);
  }
  const item = document.createElement("div");
  item.className = "toast";
  item.textContent = message;
  region.append(item);
  setTimeout(() => item.remove(), 3500);
}

export function normalizeSudanPhone(phone) {
  let value = String(phone || "").replace(/[^\d+]/g, "");
  if (!value) return "";
  if (value.startsWith("0")) value = `+249${value.slice(1)}`;
  if (/^249/.test(value)) value = `+${value}`;
  if (!/^(\+249|249)\d{9}$/.test(value)) return "";
  return value;
}

export function whatsappUrl(phone, property) {
  const number = normalizeSudanPhone(phone).replace(/^\+/, "");
  if (!number) return "#";
  const text = encodeURIComponent(`مرحباً، أريد الاستفسار عن العقار "${property.title}" - رقم الإعلان ${property.id}`);
  return `https://wa.me/${number}?text=${text}`;
}

export function dateToInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function datesOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

export function calculateBookingEnd(startDate, rentUnit, unitCount) {
  const start = new Date(`${startDate}T12:00:00`);
  if (Number.isNaN(start.getTime()) || !Number.isInteger(unitCount) || unitCount < 1) return null;
  const end = new Date(start);
  if (rentUnit === "daily") end.setDate(end.getDate() + unitCount);
  else if (rentUnit === "weekly") end.setDate(end.getDate() + (unitCount * 7));
  else if (rentUnit === "monthly") {
    const originalDay = end.getDate();
    end.setDate(1);
    end.setMonth(end.getMonth() + unitCount);
    const lastDay = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    end.setDate(Math.min(originalDay, lastDay));
  }
  else return null;
  return dateToInput(end);
}

export function calculateBookingTotal(unitPrice, unitCount) {
  if (!Number.isFinite(Number(unitPrice)) || Number(unitPrice) <= 0 || !Number.isInteger(unitCount) || unitCount < 1) return null;
  return Math.round((Number(unitPrice) * unitCount + Number.EPSILON) * 100) / 100;
}

export function calculateCommission(total, rate = 0.05) {
  if (!Number.isFinite(Number(total)) || Number(total) < 0) return null;
  if (!Number.isFinite(Number(rate)) || Number(rate) < 0 || Number(rate) > 1) return null;
  return Math.round((Number(total) * Number(rate) + Number.EPSILON) * 100) / 100;
}
