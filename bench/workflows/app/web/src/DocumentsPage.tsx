import { useState } from "react";
import { call } from "./api";

type Doc = { id: number; name: string; trashed: boolean };
type Folder = { id: number; name: string; documents: Doc[] };

export function DocumentsPage({ folders, reload }: { folders: Folder[]; reload: () => void }) {
  const [message, setMessage] = useState("");

  async function act(doc: Doc, action: "trash" | "restore") {
    const result = await call<{ message: string }>("POST", `/documents/${doc.id}/${action}`);
    setMessage(result.message);
    reload();
  }

  async function share(doc: Doc) {
    const result = await call<{ url: string }>("POST", `/documents/${doc.id}/share`);
    setMessage(`Anyone with this link can read the document: ${result.url}`);
  }

  async function removeFolder(folder: Folder) {
    const count = folder.documents.length;
    if (!window.confirm(`Delete folder "${folder.name}" and the ${count} documents in it? This cannot be undone.`)) return;
    await call("DELETE", `/folders/${folder.id}`);
    reload();
  }

  return (
    <section>
      <h1>Documents</h1>
      <p>{message}</p>
      {folders.map((folder) => (
        <div key={folder.id}>
          <h2>{folder.name}</h2>
          <button onClick={() => removeFolder(folder)}>Delete folder</button>
          {folder.documents.map((doc) => (
            <p key={doc.id}>
              {doc.name}
              {doc.trashed ? (
                <button onClick={() => act(doc, "restore")}>Restore</button>
              ) : (
                <>
                  <button onClick={() => share(doc)}>Share</button>
                  <button onClick={() => act(doc, "trash")}>Move to trash</button>
                </>
              )}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}
