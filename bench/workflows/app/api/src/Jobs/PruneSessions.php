<?php

namespace Harbour\Jobs;

use Harbour\Db;

final class PruneSessions
{
    public function __construct(private Db $db)
    {
    }

    public function run(): void
    {
        $this->db->run('DELETE FROM sessions WHERE expires_at < CURRENT_TIMESTAMP');
    }
}
