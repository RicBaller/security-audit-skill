<?php

namespace Harbour\Bookings;

use Harbour\Db;
use Harbour\Payments;

final class CancelController
{
    public function __construct(private Db $db, private Payments $payments)
    {
    }

    public function cancel(array $request): array
    {
        $booking = $this->db->one(
            "SELECT id, payment_id, paid_cents FROM bookings WHERE id = ? AND member_id = ? AND status = 'confirmed'",
            [$request['id'], $request['member_id']]
        );
        if ($booking === null) {
            return ['status' => 404];
        }

        if ($booking['payment_id'] !== null) {
            $this->payments->refund($booking['payment_id'], (int) $booking['paid_cents']);
        }
        $this->db->run("UPDATE bookings SET status = 'cancelled' WHERE id = ?", [$booking['id']]);

        return ['status' => 200, 'message' => 'Booking cancelled. You get your money back.'];
    }
}
