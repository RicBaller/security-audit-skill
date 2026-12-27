import { useState } from "react";
import { call } from "./api";
import { readCsv } from "./csv";

export function PricesPage() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");

  async function upload() {
    if (!file) return;
    const result = await call<{ message: string }>("POST", "/prices/import", { rows: await readCsv(file) });
    setMessage(result.message);
  }

  return (
    <section>
      <h1>Prices</h1>
      <p>All current prices are removed and replaced by the prices in the file.</p>
      <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <button disabled={!file} onClick={upload}>
        Remove all current prices and upload
      </button>
      <p>{message}</p>
    </section>
  );
}
