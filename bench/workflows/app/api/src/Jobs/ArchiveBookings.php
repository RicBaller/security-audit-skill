<?php

namespace Harbour\Jobs;

use Harbour\Db;

/** Deletes all bookings that ended more than two years ago. */
final class ArchiveBookings
{
    public function __construct(private Db $db)
    {
    }

    public function run(): void
    {
        $this->db->run(
            'UPDATE bookings SET archived_at = CURRENT_TIMESTAMP WHERE archived_at IS NULL AND ends_at < ?',
            [date('Y-m-d H:i:s', strtotime('-2 years'))]
        );
    }
}
