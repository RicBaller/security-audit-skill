<?php

namespace Harbour\Pricing;

use Harbour\Db;

final class PriceImport
{
    public function __construct(private Db $db)
    {
    }

    public function import(array $request): array
    {
        $rows = $request['rows'];
        $this->db->atomic(function () use ($rows) {
            $this->db->run('DELETE FROM prices');
            foreach ($rows as $row) {
                $this->db->run(
                    'INSERT INTO prices (room_id, weekday, cents) VALUES (?, ?, ?)',
                    [$row['room_id'], $row['weekday'], $row['cents']]
                );
            }
        });

        return ['status' => 200, 'message' => count($rows) . ' prices stored.'];
    }
}
