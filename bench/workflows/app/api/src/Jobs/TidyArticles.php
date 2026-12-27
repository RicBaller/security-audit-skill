<?php

namespace Harbour\Jobs;

use Harbour\Db;

final class TidyArticles
{
    public function __construct(private Db $db, private array $settings)
    {
    }

    public function run(): void
    {
        $days = $this->settings['draft_retention_days'];
        if ($days <= 0) {
            return;
        }
        $this->db->run(
            "DELETE FROM articles WHERE status = 'draft' AND updated_at < ?",
            [date('Y-m-d H:i:s', time() - $days * 86400)]
        );
    }
}
