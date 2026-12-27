<?php

use Harbour\Jobs\ArchiveBookings;
use Harbour\Jobs\PruneSessions;
use Harbour\Jobs\TidyArticles;

// cron expression => job
return [
    '10 * * * *' => PruneSessions::class,
    '30 2 * * *' => TidyArticles::class,
    '0 4 * * 0' => ArchiveBookings::class,
];
