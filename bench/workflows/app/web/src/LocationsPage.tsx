import { call } from "./api";

type Location = { id: number; name: string };

export function LocationsPage({ locations, reload }: { locations: Location[]; reload: () => void }) {
  async function remove(location: Location) {
    if (!window.confirm(`Delete location "${location.name}"?`)) return;
    await call("DELETE", `/locations/${location.id}`);
    reload();
  }

  return (
    <section>
      <h1>Locations</h1>
      {locations.map((location) => (
        <p key={location.id}>
          {location.name} <button onClick={() => remove(location)}>Delete</button>
        </p>
      ))}
    </section>
  );
}
