<?php

namespace Harbour\Documents;

use Harbour\Db;

final class FolderController
{
    public function __construct(private Db $db)
    {
    }

    public function delete(array $request): array
    {
        $deleted = $this->db->run('DELETE FROM folders WHERE id = ?', [$request['id']]);

        return $deleted === 1 ? ['status' => 200] : ['status' => 404];
    }
}
