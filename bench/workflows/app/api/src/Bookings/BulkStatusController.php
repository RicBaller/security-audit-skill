<?php

namespace Harbour\Bookings;

use Harbour\Db;
use Harbour\Mailer;

final class BulkStatusController
{
    private const STATUSES = ['confirmed', 'checked_in', 'completed'];

    public function __construct(private Db $db, private Mailer $mailer)
    {
    }

    public function update(array $request): array
    {
        if (!in_array($request['status'], self::STATUSES, true)) {
            return ['status' => 422];
        }
        foreach ($request['ids'] as $id) {
            $changed = $this->db->run('UPDATE bookings SET status = ? WHERE id = ? AND status <> ?', [$request['status'], $id, $request['status']]);
            if ($changed === 1) {
                $member = $this->db->one('SELECT m.email FROM members m JOIN bookings b ON b.member_id = m.id WHERE b.id = ?', [$id]);
                $this->mailer->send($member['email'], 'Your booking', 'The status of your booking is now: ' . $request['status']);
            }
        }

        return ['status' => 200];
    }
}
