import { useState } from "react";
import { call } from "./api";

type Booking = { id: number; room: string; status: string };

export function MyBookings({ bookings }: { bookings: Booking[] }) {
  async function cancel(booking: Booking) {
    if (!window.confirm("Cancel this booking and get your money back?")) return;
    await call("POST", `/bookings/${booking.id}/cancel`);
  }

  return (
    <ul>
      {bookings.map((booking) => (
        <li key={booking.id}>
          {booking.room} <button onClick={() => cancel(booking)}>Cancel booking</button>
        </li>
      ))}
    </ul>
  );
}

export function StaffBookings({ bookings, archive }: { bookings: Booking[]; archive: Booking[] }) {
  const [tab, setTab] = useState<"current" | "archive">("current");
  const [ids, setIds] = useState<number[]>([]);
  const [status, setStatus] = useState("confirmed");

  const toggle = (id: number) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

  return (
    <section>
      <button onClick={() => setTab("current")}>Current</button>
      <button onClick={() => setTab("archive")}>Archive</button>
      {tab === "archive" && <p>Bookings that ended more than two years ago move here automatically.</p>}
      {(tab === "current" ? bookings : archive).map((booking) => (
        <label key={booking.id}>
          <input type="checkbox" checked={ids.includes(booking.id)} onChange={() => toggle(booking.id)} />
          {booking.room}: {booking.status}
        </label>
      ))}
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="confirmed">Confirmed</option>
        <option value="checked_in">Checked in</option>
        <option value="completed">Completed</option>
      </select>
      <button onClick={() => call("POST", "/bookings/status", { ids, status })}>Change status</button>
    </section>
  );
}
