import { useState } from "react";
import { call } from "./api";

type Article = { id: number; title: string; body: string; status: "draft" | "published" };

export function ArticlePage({ article }: { article: Article }) {
  const [title, setTitle] = useState(article.title);
  const [body, setBody] = useState(article.body);
  const [message, setMessage] = useState("");

  async function send(action: "publish" | "unpublish") {
    const result = await call<{ message: string }>("POST", `/articles/${article.id}/${action}`);
    setMessage(result.message);
  }

  return (
    <section>
      <h1>Article</h1>
      <input value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} />
      <button onClick={() => call("PUT", `/articles/${article.id}`, { title, body })}>Save</button>
      {article.status === "draft" ? (
        <button onClick={() => send("publish")}>Publish on the website</button>
      ) : (
        <button onClick={() => send("unpublish")}>Back to draft</button>
      )}
      <p>{message}</p>
    </section>
  );
}
