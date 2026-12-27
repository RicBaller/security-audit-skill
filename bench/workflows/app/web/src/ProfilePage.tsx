import { useState } from "react";
import { call } from "./api";

export function ProfilePage({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(false);

  async function save() {
    await call("PUT", "/me/name", { display_name: value });
    setSaved(true);
  }

  return (
    <section>
      <h1>Your profile</h1>
      <label>
        Name shown to others
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button onClick={save}>Save</button>
      {saved && <p>Your name is saved.</p>}
    </section>
  );
}
