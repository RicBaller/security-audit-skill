<?php

namespace Harbour;

interface Mailer
{
    public function send(string $to, string $subject, string $text): void;
}
