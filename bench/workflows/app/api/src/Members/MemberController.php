<?php

namespace Harbour\Members;

use Harbour\Db;

final class MemberController
{
    public function __construct(private Db $db)
    {
    }

    public function rename(array $request): array
    {
        $name = trim((string) $request['display_name']);
        if ($name === '' || mb_strlen($name) > 190) {
            return ['status' => 422, 'message' => 'Enter a name of at most 190 characters.'];
        }
        $this->db->run('UPDATE members SET display_name = ? WHERE id = ?', [$name, $request['member_id']]);

        return ['status' => 200];
    }

    public function setGroups(array $request): array
    {
        $this->db->atomic(function () use ($request) {
            $this->db->run('DELETE FROM member_groups WHERE member_id = ?', [$request['id']]);
            foreach (array_unique($request['groups']) as $group) {
                $this->db->run('INSERT INTO member_groups (member_id, group_name) VALUES (?, ?)', [$request['id'], $group]);
            }
        });

        return ['status' => 200];
    }
}
