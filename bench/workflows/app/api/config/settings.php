<?php

return [
    'mail_from' => getenv('MAIL_FROM') ?: 'noreply@harbour.example',
    'session_hours' => 12,
    // 0 turns the clean-up off.
    'draft_retention_days' => (int) (getenv('DRAFT_RETENTION_DAYS') ?: 0),
];
