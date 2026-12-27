<?php

namespace Harbour;

interface Payments
{
    /** Safe to repeat: the provider refunds one payment at most once. */
    public function refund(string $paymentId, int $cents): void;
}
