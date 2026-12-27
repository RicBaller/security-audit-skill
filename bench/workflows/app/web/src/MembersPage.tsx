import { useState } from "react";
import { call } from "./api";
import { readCsv } from "./csv";

type Member = { id: number; name: string; groups: string[] };

export function MembersPage({ members, allGroups }: { members: Member[]; allGroups: string[] }) {
  const [message, setMessage] = useState("");

  async function upload(file: File) {
    const result = await call<{ message: string }>("POST", "/members/import", { rows: await readCsv(file) });
    setMessage(result.message);
  }

  return (
    <section>
      <h1>Members</h1>
      <label>
        Add or update members from a CSV file
        <input type="file" accept=".csv" onChange={(e) => e.target.files && upload(e.target.files[0])} />
      </label>
      <p>{message}</p>
      {members.map((member) => (
        <GroupEditor key={member.id} member={member} allGroups={allGroups} />
      ))}
    </section>
  );
}

function GroupEditor({ member, allGroups }: { member: Member; allGroups: string[] }) {
  const [groups, setGroups] = useState(member.groups);

  const toggle = (group: string) =>
    setGroups(groups.includes(group) ? groups.filter((g) => g !== group) : [...groups, group]);

  return (
    <fieldset>
      <legend>{member.name}</legend>
      {allGroups.map((group) => (
        <label key={group}>
          <input type="checkbox" checked={groups.includes(group)} onChange={() => toggle(group)} />
          {group}
        </label>
      ))}
      <button onClick={() => call("PUT", `/members/${member.id}/groups`, { groups })}>Save groups</button>
    </fieldset>
  );
}
