import React, { useEffect, useMemo, useState } from "react";
import { apiRequest } from "./api.js";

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

const HOTEL_NAME = "Veloura Stay";
const ROOM_IMAGES = {
  Standard: "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80",
  Deluxe: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80",
  Suite: "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=900&q=80",
  Presidential: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=900&q=80",
};
const PAGES = [
  { href: "/book", label: "Book" },
  { href: "/rooms", label: "Rooms" },
  { href: "/history", label: "History" },
];
const PAGE_TITLES = {
  "/": "Welcome",
  "/book": "Book a stay",
  "/rooms": "Our rooms",
  "/history": "Booking history",
};

const today = () => new Date().toISOString().split("T")[0];
const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
const nightsBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const roomOf = (number) => ROOMS.find((room) => room.room_number === Number(number));

function RoomCards() {
  return (
    <div className="cards">
      {ROOMS.map((room) => (
        <article className="card" key={room.room_number}>
          <div className="room-image-wrap">
            <img className="room-image" src={ROOM_IMAGES[room.room_type]} alt={`${room.room_type} room interior`} loading="lazy" />
            <span className="room-type">{room.room_type}</span>
          </div>
          <div className="room-info">
            <h2>Room {room.room_number}</h2>
            <p className="price">{money(room.price_night)}<small> / night</small></p>
            <a className="room-book-link" href={`/book?room=${room.room_number}`}>
              Book this room <span aria-hidden="true">→</span>
            </a>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const page = Object.hasOwn(PAGE_TITLES, path) ? path : "/";
  const [guestName, setGuestName] = useState("");
  const [contact, setContact] = useState("");
  const roomFromUrl = new URLSearchParams(window.location.search).get("room");
  const [roomNumber, setRoomNumber] = useState(String(roomOf(roomFromUrl)?.room_number || ROOMS[0].room_number));
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [errors, setErrors] = useState({});
  const [bookingBusy, setBookingBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [historyPhone, setHistoryPhone] = useState("");
  const [historyRows, setHistoryRows] = useState([]);
  const [historyNotice, setHistoryNotice] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);

  useEffect(() => {
    document.title = `${PAGE_TITLES[page]} | ${HOTEL_NAME}`;
  }, [page]);

  const bill = useMemo(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return null;
    const nights = nightsBetween(checkIn, checkOut);
    const room = roomOf(roomNumber);
    return { nights, total: nights * room.price_night, room };
  }, [checkIn, checkOut, roomNumber]);

  const validateBooking = () => {
    const nextErrors = {};
    if (!/^[A-Za-z][A-Za-z .'-]{1,}$/.test(guestName.trim())) {
      nextErrors.name = "Enter a valid name";
    }
    if (!/^[6-9]\d{9}$/.test(contact.trim())) {
      nextErrors.contact = "Enter a valid 10-digit mobile number";
    }
    if (!checkIn || !checkOut) {
      nextErrors.date = "Choose both dates";
    } else if (checkIn < today()) {
      nextErrors.date = "Check-in cannot be in the past";
    } else if (checkOut <= checkIn) {
      nextErrors.date = "Check-out must be after check-in";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitBooking = async (event) => {
    event.preventDefault();
    if (bookingBusy || !validateBooking()) return;

    const room = Number(roomNumber);
    setBookingBusy(true);
    try {
      const { reservation: record, total } = await apiRequest("/api/reservations", {
        method: "POST",
        body: JSON.stringify({
          guest_name: guestName.trim(),
          room_number: room,
          contact_number: contact.trim(),
          check_in: checkIn,
          check_out: checkOut,
        }),
      });
      setMessage({ ok: true, text: `Booking #${record.id} confirmed for ${record.guest_name}. Total bill: ${money(total)}` });
      setGuestName("");
      setContact("");
      setCheckIn("");
      setCheckOut("");
    } catch (error) {
      setMessage({ ok: false, text: error.message });
    } finally {
      setBookingBusy(false);
    }
  };

  const submitHistoryLookup = async (event) => {
    event.preventDefault();
    setHistoryNotice("");
    setHistoryRows([]);
    if (!/^[6-9]\d{9}$/.test(historyPhone.trim())) {
      setHistoryNotice("Enter a valid 10-digit mobile number.");
      return;
    }

    setHistoryBusy(true);
    try {
      const rows = await apiRequest(
        `/api/reservations/history?contact_number=${encodeURIComponent(historyPhone.trim())}`,
      );
      setHistoryRows(rows);
      if (!rows.length) setHistoryNotice("No reservations were found for that mobile number.");
    } catch (error) {
      setHistoryNotice(error.message);
    } finally {
      setHistoryBusy(false);
    }
  };

  return (
    <>
      <header className="site-header">
        <a className="logo" href="/" aria-label={`${HOTEL_NAME} home`}>{HOTEL_NAME}</a>
        <nav className="links" aria-label="Main navigation">
          {PAGES.map(({ href, label }) => (
            <a key={href} href={href} aria-current={page === href ? "page" : undefined}>{label}</a>
          ))}
        </nav>
      </header>

      <main className="page-main">
        {page === "/" && (
          <section className="welcome-page">
            <div className="welcome-copy">
              <p className="eyebrow">A MORE PERSONAL KIND OF STAY</p>
              <h1>Make room for something wonderful.</h1>
              <p className="lead">Thoughtful rooms, an easy booking experience, and a stay that feels like yours.</p>
              <div className="home-actions">
                <a className="btn" href="/book">Find your stay <span aria-hidden="true">→</span></a>
                <a className="btn btn-secondary" href="/rooms">Explore rooms</a>
              </div>
            </div>
            <div className="welcome-note">
              <span className="welcome-note-mark" aria-hidden="true">G</span>
              <p>Settle in.<br /><strong>You're right where you belong.</strong></p>
            </div>
            <div className="welcome-footer">
              <span>YOUR STAY, YOUR WAY</span>
              <span>01 — 10 thoughtfully appointed rooms</span>
            </div>
          </section>
        )}

        {page === "/" && (
          <section className="home-discover">
            <div>
              <p className="eyebrow">MADE FOR A BETTER STAY</p>
              <h2>Room to slow down.<br />Space to feel at home.</h2>
            </div>
            <p>Browse our room collection, find the right fit for your dates, and keep your reservation details close at hand.</p>
          </section>
        )}

        {page === "/" && (
            <div className="home-links">
              <a href="/rooms"><span className="home-link-kicker">01 / THE COLLECTION</span><h2>Find your room</h2><p>Explore the rooms and choose the one that feels right.</p><span className="home-link-arrow" aria-hidden="true">↗</span></a>
              <a href="/history"><span className="home-link-kicker">02 / YOUR RESERVATION</span><h2>Your booking, all in one place</h2><p>Look up your reservation details using your mobile number.</p><span className="home-link-arrow" aria-hidden="true">↗</span></a>
            </div>
        )}

        {page === "/rooms" && (
          <section className="page-section">
            <div className="page-heading">
              <p className="eyebrow">THE ROOM COLLECTION</p>
              <h1>A place to call yours.</h1>
              <p className="lead">Discover your kind of comfort. Every room has its own character, with prices shown clearly per night.</p>
            </div>
            <RoomCards />
          </section>
        )}

        {page === "/book" && (
          <section className="page-section">
            <div className="page-heading">
              <p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
              <h1>Let's plan your stay.</h1>
              <p className="lead">Choose your room and dates. We'll keep the total right here, before you confirm.</p>
            </div>
            <div className="booking-layout">
              <div className="panel booking-panel">
                <div className="form-intro">
                  <span className="step-number">01</span>
                  <div><h2>Your details</h2><p>Just the essentials to confirm your reservation.</p></div>
                </div>
                <form noValidate onSubmit={submitBooking}>
                  <div className="grid">
                    <label htmlFor="guest-name">Guest name
                      <input id="guest-name" type="text" autoComplete="name" placeholder="Full name" aria-invalid={Boolean(errors.name)} aria-describedby="guest-name-error" value={guestName} onChange={(event) => setGuestName(event.target.value)} />
                      <small id="guest-name-error" className="err">{errors.name || ""}</small>
                    </label>
                    <label htmlFor="contact-number">Contact number
                      <input id="contact-number" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile" maxLength="10" aria-invalid={Boolean(errors.contact)} aria-describedby="contact-number-error" value={contact} onChange={(event) => setContact(event.target.value.replace(/\D/g, ""))} />
                      <small id="contact-number-error" className="err">{errors.contact || ""}</small>
                    </label>
                    <label htmlFor="room-number">Choose your room
                      <select id="room-number" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)}>
                        {ROOMS.map((room) => (
                          <option key={room.room_number} value={room.room_number}>
                            {room.room_number} - {room.room_type} ({money(room.price_night)} / night)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label htmlFor="check-in">Check-in
                      <input id="check-in" type="date" min={today()} aria-invalid={Boolean(errors.date)} aria-describedby="stay-date-error" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
                    </label>
                    <label htmlFor="check-out">Check-out
                      <input id="check-out" type="date" min={checkIn || today()} aria-invalid={Boolean(errors.date)} aria-describedby="stay-date-error" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
                      <small id="stay-date-error" className="err">{errors.date || ""}</small>
                    </label>
                  </div>

                  <div className="form-submit">
                    <p>Your reservation details are used to find your booking later.</p>
                    <button type="submit" className="btn" disabled={bookingBusy}>
                      {bookingBusy ? "Confirming your stay..." : "Confirm reservation"}
                      {!bookingBusy && <span aria-hidden="true">→</span>}
                    </button>
                  </div>
                  {message && (
                    <p id="msg" className={`booking-message ${message.ok ? "ok" : "bad"}`} role={message.ok ? "status" : "alert"}>
                      {message.text}
                      {message.ok && <> <a href="/history">View booking history →</a></>}
                    </p>
                  )}
                </form>
              </div>
              <aside className="booking-summary" aria-live="polite">
                <div className="summary-image-wrap">
                  <img className="summary-image" src={ROOM_IMAGES[bill?.room.room_type || roomOf(roomNumber).room_type]} alt={`${roomOf(roomNumber).room_type} room preview`} />
                  <span className="summary-image-label">YOUR ROOM</span>
                </div>
                <div className="summary-content">
                  <p className="eyebrow">YOUR STAY</p>
                  <h2>Room {roomNumber}</h2>
                  <p className="summary-room-type">{roomOf(roomNumber).room_type} · {money(roomOf(roomNumber).price_night)} per night</p>
                  <div className="summary-rule" />
                  <div className="summary-line"><span>Check-in</span><strong>{checkIn || "Choose a date"}</strong></div>
                  <div className="summary-line"><span>Check-out</span><strong>{checkOut || "Choose a date"}</strong></div>
                  <div className="summary-line"><span>Nights</span><strong>{bill ? bill.nights : "—"}</strong></div>
                  <div className="summary-total"><span>{bill ? "Estimated total" : "Total will appear here"}</span><strong>{bill ? money(bill.total) : "—"}</strong></div>
                  <a className="summary-link" href="/rooms">Explore all rooms <span aria-hidden="true">→</span></a>
                </div>
              </aside>
            </div>
          </section>
        )}

        {page === "/history" && (
          <section className="page-section">
            <div className="page-heading">
              <p className="eyebrow">YOUR STAYS</p>
              <h1>Booking history</h1>
              <p className="lead">Enter the mobile number used for your reservations to find your bookings.</p>
            </div>
            <div className="panel history-panel">
              <div className="form-intro">
                <span className="step-number">01</span>
                <div><h2>Find your reservation</h2><p>Use the mobile number you provided when booking.</p></div>
              </div>
              <form className="history-form" onSubmit={submitHistoryLookup}>
                <label htmlFor="history-phone">Mobile number</label>
                <div className="history-search">
                  <input
                    id="history-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="10-digit mobile"
                    maxLength="10"
                    value={historyPhone}
                    onChange={(event) => setHistoryPhone(event.target.value.replace(/\D/g, ""))}
                  />
                  <button className="btn" type="submit" disabled={historyBusy}>
                    {historyBusy ? "Searching..." : "Find bookings"}
                  </button>
                </div>
              </form>
              <p className="privacy-note"><span aria-hidden="true">i</span> For your privacy, only enter a mobile number you are authorized to use. Anyone who knows the number may be able to view its booking history.</p>
              {historyNotice && <p className="history-notice" role="status">{historyNotice}</p>}
              {historyRows.length > 0 && (
                <div className="table-wrap history-results">
                  <table>
                    <thead><tr><th>Booking</th><th>Guest</th><th>Room</th><th>Stay</th><th>Total</th><th>Booked on</th></tr></thead>
                    <tbody>
                      {historyRows.map((row) => (
                        <tr key={row.id}>
                          <td>#{row.id}</td>
                          <td>{row.guest_name}</td>
                          <td>{row.room_number}</td>
                          <td>{row.check_in} → {row.check_out} ({nightsBetween(row.check_in, row.check_out)}n)</td>
                          <td>{money(row.total_bill)}</td>
                          <td>{new Date(row.reservation_date).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

      </main>

      <footer>{HOTEL_NAME}</footer>
    </>
  );
}
