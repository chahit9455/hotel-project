// ---------- Data (mirrors the `room` and `reservation` tables in backend/schema.sql) ----------
const ROOMS = [
  { room_number: 101, room_type: "Standard", price_night: 1800 },
  { room_number: 102, room_type: "Standard", price_night: 1800 },
  { room_number: 103, room_type: "Standard", price_night: 1800 },
  { room_number: 201, room_type: "Deluxe", price_night: 2800 },
  { room_number: 202, room_type: "Deluxe", price_night: 2800 },
  { room_number: 203, room_type: "Deluxe", price_night: 2800 },
  { room_number: 301, room_type: "Suite", price_night: 4500 },
  { room_number: 302, room_type: "Suite", price_night: 4500 },
  { room_number: 401, room_type: "Presidential", price_night: 8000 },
  { room_number: 402, room_type: "Presidential", price_night: 8000 },
];

const KEY = "hotel_reservations";
const $ = (id) => document.getElementById(id);
const money = (n) => "₹" + n.toLocaleString("en-IN");

// localStorage stands in for persistent storage in this front-end demo.
// Use the server API instead when connecting this demo to the database.
const load = () => JSON.parse(localStorage.getItem(KEY) || "[]");
const save = (rows) => localStorage.setItem(KEY, JSON.stringify(rows));

const today = () => new Date().toISOString().split("T")[0];
const nightsBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const roomOf = (n) => ROOMS.find((r) => r.room_number === Number(n));

// ---------- Rendering ----------
function renderRooms() {
  $("roomCards").innerHTML = ROOMS.map(
    (r) => `<div class="card"><h3>Room ${r.room_number}</h3><small>${r.room_type}</small>
            <div class="price">${money(r.price_night)}<small> / night</small></div></div>`
  ).join("");
  $("roomNumber").innerHTML = ROOMS.map(
    (r) => `<option value="${r.room_number}">${r.room_number} – ${r.room_type} (${money(r.price_night)})</option>`
  ).join("");
}

function renderTable() {
  const q = $("search").value.trim().toLowerCase();
  const all = load();
  const rows = all.filter((r) =>
    [r.guest_name, r.room_number, r.contact_number].join(" ").toLowerCase().includes(q)
  );
  $("tbody").innerHTML = rows.length
    ? rows.map((r) => {
        const n = nightsBetween(r.check_in, r.check_out);
        return `<tr><td>${r.id}</td><td>${escapeHtml(r.guest_name)}</td><td>${r.room_number}</td>
          <td>${r.contact_number}</td><td>${r.check_in} → ${r.check_out} (${n}n)</td>
          <td>${money(n * roomOf(r.room_number).price_night)}</td>
          <td>${new Date(r.reservation_date).toLocaleString()}</td>
          <td><button class="del" onclick="cancelBooking(${r.id})">Cancel</button></td></tr>`;
      }).join("")
    : `<tr><td colspan="8" class="empty">No reservations found</td></tr>`;

  const revenue = all.reduce((s, r) => s + nightsBetween(r.check_in, r.check_out) * roomOf(r.room_number).price_night, 0);
  const t = today();
  const busy = new Set(all.filter((r) => r.check_in <= t && r.check_out > t).map((r) => r.room_number));
  $("statCount").textContent = all.length;
  $("statRevenue").textContent = money(revenue);
  $("statFree").textContent = ROOMS.length - busy.size;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- Bill preview ----------
function updateBill() {
  const a = $("checkIn").value, b = $("checkOut").value;
  if (a && b && b > a) {
    const n = nightsBetween(a, b), r = roomOf($("roomNumber").value);
    $("billBox").innerHTML = `${n} night(s) × ${money(r.price_night)}<br>Total: ${money(n * r.price_night)}`;
  } else {
    $("billBox").textContent = "Select dates to see your bill";
  }
}

// ---------- Validation ----------
function validate() {
  let ok = true;
  $("eName").textContent = $("eContact").textContent = $("eDate").textContent = "";
  if (!/^[A-Za-z][A-Za-z .'-]{1,}$/.test($("guestName").value.trim())) {
    $("eName").textContent = "Enter a valid name"; ok = false;
  }
  if (!/^[6-9]\d{9}$/.test($("contact").value.trim())) {
    $("eContact").textContent = "Enter a valid 10-digit mobile number"; ok = false;
  }
  const a = $("checkIn").value, b = $("checkOut").value;
  if (!a || !b) { $("eDate").textContent = "Choose both dates"; ok = false; }
  else if (a < today()) { $("eDate").textContent = "Check-in cannot be in the past"; ok = false; }
  else if (b <= a) { $("eDate").textContent = "Check-out must be after check-in"; ok = false; }
  return ok;
}

// Same logic as the overlap SELECT in schema.sql
function isDoubleBooked(room, a, b) {
  return load().some((r) => r.room_number === room && r.check_in < b && r.check_out > a);
}

// ---------- Actions ----------
function showMsg(text, ok) {
  $("msg").textContent = text;
  $("msg").className = ok ? "ok" : "bad";
}

$("bookingForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validate()) return;
  const room = Number($("roomNumber").value), a = $("checkIn").value, b = $("checkOut").value;
  if (isDoubleBooked(room, a, b)) {
    showMsg(`Room ${room} is already booked for those dates. Please pick another room or dates.`, false);
    return;
  }
  const rows = load();
  const rec = {
    id: rows.length ? Math.max(...rows.map((r) => r.id)) + 1 : 1,
    guest_name: $("guestName").value.trim(),
    room_number: room,
    contact_number: $("contact").value.trim(),
    check_in: a,
    check_out: b,
    reservation_date: new Date().toISOString(),
  };
  rows.push(rec);
  save(rows);

  const total = nightsBetween(a, b) * roomOf(room).price_night;
  showMsg(`Booking #${rec.id} confirmed for ${rec.guest_name}. Total bill: ${money(total)}`, true);
  $("sqlOut").textContent =
`INSERT INTO reservation (guest_name, room_number, contact_number, check_in, check_out)
VALUES ('${rec.guest_name.replace(/'/g, "''")}', ${room}, '${rec.contact_number}', '${a}', '${b}');`;
  e.target.reset();
  updateBill();
  renderTable();
});

function cancelBooking(id) {
  if (!confirm(`Cancel reservation #${id}?`)) return;
  save(load().filter((r) => r.id !== id));
  $("sqlOut").textContent = `DELETE FROM reservation WHERE id = ${id};`;
  renderTable();
}

// ---------- Init ----------
renderRooms();
$("checkIn").min = $("checkOut").min = today();
["checkIn", "checkOut", "roomNumber"].forEach((id) => $(id).addEventListener("change", updateBill));
$("checkIn").addEventListener("change", () => { $("checkOut").min = $("checkIn").value || today(); });
$("search").addEventListener("input", renderTable);
renderTable();
