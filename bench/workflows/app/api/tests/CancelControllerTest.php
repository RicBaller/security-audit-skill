<?php

namespace Harbour\Tests;

use Harbour\Bookings\CancelController;

final class CancelControllerTest extends DatabaseTestCase
{
    public function testCouponCanBeUsedAgainAfterCancellation(): void
    {
        $this->insertBooking(id: 7, memberId: 3, coupon: 'SPRING');

        (new CancelController($this->db, $this->payments))->cancel(['id' => 7, 'member_id' => 3]);

        self::assertNull($this->db->one('SELECT redeemed_at FROM coupons WHERE code = ?', ['SPRING'])['redeemed_at']);
    }
}
