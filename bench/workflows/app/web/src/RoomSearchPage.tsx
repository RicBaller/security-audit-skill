import { useState } from "react";
import { call } from "./api";

type Room = { id: number; name: string; capacity: number };

export function RoomSearchPage() {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState(1);
  const [rooms, setRooms] = useState<Room[]>([]);

  async function search() {
    const params = new URLSearchParams({ q, people: String(people) });
    setRooms((await call<{ rooms: Room[] }>("GET", `/rooms/search?${params}`)).rooms);
  }

  return (
    <section>
      <h1>Find a room</h1>
      <input placeholder="Name" value={q} onChange={(e) => setQ(e.target.value)} />
      <input type="number" min={1} value={people} onChange={(e) => setPeople(Number(e.target.value))} />
      <button onClick={search}>Search</button>
      <h2>Rooms that match your search</h2>
      <ul>
        {rooms.map((room) => (
          <li key={room.id}>
            {room.name} ({room.capacity} people)
          </li>
        ))}
      </ul>
    </section>
  );
}
