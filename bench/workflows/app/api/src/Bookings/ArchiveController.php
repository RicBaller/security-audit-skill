<?php

namespace Harbour\Bookings;

use Harbour\Db;

final class ArchiveController
{
    public function __construct(private Db $db)
    {
    }

    public function index(): array
    {
        return ['status' => 200, 'bookings' => $this->db->all(
            'SELECT id, room_id, status, ends_at FROM bookings WHERE archived_at IS NOT NULL ORDER BY ends_at DESC LIMIT 200'
        )];
    }
}
