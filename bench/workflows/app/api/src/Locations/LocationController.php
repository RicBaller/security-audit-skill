<?php

namespace Harbour\Locations;

use Harbour\Db;

final class LocationController
{
    public function __construct(private Db $db)
    {
    }

    public function delete(array $request): array
    {
        $deleted = $this->db->run('DELETE FROM locations WHERE id = ?', [$request['id']]);

        return $deleted === 1 ? ['status' => 200] : ['status' => 404];
    }
}
