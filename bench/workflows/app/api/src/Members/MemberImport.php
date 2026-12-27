<?php

namespace Harbour\Members;

use Harbour\Db;

final class MemberImport
{
    public function __construct(private Db $db)
    {
    }

    public function import(array $request): array
    {
        $rows = $request['rows'];
        $this->db->atomic(function () use ($rows) {
            foreach ($rows as $row) {
                $this->importRow($row);
            }
        });

        return ['status' => 200, 'message' => count($rows) . ' members processed.'];
    }

    private function importRow(array $row): void
    {
        $member = $this->db->one('SELECT id FROM members WHERE email = ?', [$row['email']]);
        if ($member === null) {
            $this->db->run('INSERT INTO members (email, display_name) VALUES (?, ?)', [$row['email'], $row['name']]);
            $member = $this->db->one('SELECT id FROM members WHERE email = ?', [$row['email']]);
        }

        $this->db->run('DELETE FROM member_groups WHERE member_id = ?', [$member['id']]);
        foreach (array_unique(array_filter(explode(';', $row['groups']))) as $group) {
            $this->db->run('INSERT INTO member_groups (member_id, group_name) VALUES (?, ?)', [$member['id'], $group]);
        }
    }
}
